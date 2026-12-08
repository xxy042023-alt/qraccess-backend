import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import qrcode from 'qrcode-generator';
import { apiBase, loadState, perform } from './api';
import Scanner from './Scanner';

const web = Platform.OS === 'web';
const tabs = [['project', 'Project'], ['mobile', 'Mobile app'], ['admin', 'Admin web'], ['door', 'Door simulator']];
const mobileTabs = ['Home', 'Rooms', 'Pass', 'History', 'Profile'];
const adminTabs = ['Overview', 'Registrations', 'Accounts & access', 'Facilities & bookings', 'Access activity', 'Demo policies'];
const slots = [['now', 'Current demo slot'], ['later', 'Next demo slot']];
const green = '#1b4838';
const RequestPending = createContext(false);
const readRoute = () => web && tabs.some(([key]) => '#' + key === location.hash) ? location.hash.slice(1) : web ? 'project' : 'mobile';
const secondsLeft = (until, now) => Math.max(0, Math.ceil(((until || 0) - now) / 1000));

function Button({ title, onPress, selected, disabled, primary }) {
  const pending = useContext(RequestPending);
  disabled = disabled || pending;
  const solid = primary || selected;
  return <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityState={{ disabled, selected }}
    style={({ pressed }) => [s.button, solid && s.solid, pressed && s.pressed, disabled && s.disabled]}>
    <Text style={[s.buttonText, solid && s.white]}>{title}</Text>
  </Pressable>;
}

const Row = ({ children }) => <View style={s.row}>{children}</View>;
const Card = ({ title, children }) => <View style={s.card}>{title && <Text style={s.cardTitle}>{title}</Text>}{children}</View>;
const Copy = ({ children, selectable }) => <Text selectable={selectable} style={s.copy}>{children}</Text>;
const Strong = ({ children }) => <Text style={s.strong}>{children}</Text>;
const Title = ({ title, children }) => <View style={s.heading}><Text accessibilityRole="header" style={s.title}>{title}</Text>{children && <Copy>{children}</Copy>}</View>;
function Field({ label, value, onChangeText, ...props }) {
  return <View style={s.field}><Text style={s.strong}>{label}</Text><TextInput
    accessibilityLabel={label} value={value} onChangeText={onChangeText} style={s.input} placeholderTextColor="#626f66" {...props}
  /></View>;
}
function Badge({ label }) {
  const style = ['Approved', 'Active', 'Confirmed', 'Open', 'Unlocked'].includes(label) ? s.good
    : ['Denied', 'Rejected', 'Suspended', 'Closed'].includes(label) ? s.bad : s.neutral;
  return <Text style={[s.badge, style]}>{label}</Text>;
}

function Choices({ values, value, onChange }) {
  return <Row>{values.map(([key, label]) => <Button key={key} title={label} selected={key === value} onPress={() => onChange(key)} />)}</Row>;
}

function EventList({ events, state }) {
  return events.length ? events.map(event => <View key={event.id} style={s.list}>
    <Row><Badge label={event.status} /><Strong>{state.rooms.find(r => r.id === event.roomId)?.entry}</Strong></Row>
    <Copy>{event.reason}</Copy>
    <Copy>{state.users.find(u => u.id === event.userId)?.name || 'Unknown account'} · {new Date(event.time).toLocaleString()}</Copy>
  </View>) : <Copy>No matching access records.</Copy>;
}

function Qr({ code }) {
  const rows = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(code);
    qr.make();
    const size = qr.getModuleCount();
    return Array.from({ length: size }, (_, row) => {
      const blocks = [];
      for (let col = 0; col < size; col++) {
        if (!qr.isDark(row, col)) continue;
        const start = col;
        while (col + 1 < size && qr.isDark(row, col + 1)) col++;
        blocks.push([start, col - start + 1]);
      }
      return blocks;
    });
  }, [code]);
  const cell = Math.floor(200 / rows.length);
  return <View accessible accessibilityRole="image" accessibilityLabel="Scannable demo QR" style={s.qr}>
    {rows.map((blocks, row) => <View key={row} style={{ width: rows.length * cell, height: cell }}>
      {blocks.map(([start, length]) => <View key={start} style={{
        position: 'absolute', backgroundColor: '#000', width: length * cell, height: cell, left: start * cell
      }} />)}
    </View>)}
  </View>;
}

function Mobile({ state, change, now, notify }) {
  const [userId, setUser] = useState('student');
  const [application, setApplication] = useState(null);
  const [tab, setTab] = useState('Home');
  const [entrance, setEntrance] = useState('atlas');
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [pass, setPass] = useState(null);
  const [bio, setBio] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const user = state.users.find(u => u.id === userId);
  const applicant = state.users.find(u => u.id === application);
  if (user?.status !== 'Active') return <>
    <Title title="Welcome to Gatehouse">Choose an approved sample account or submit a sample application.</Title>
    <Card title="Sample accounts">
      {state.users.filter(u => u.status === 'Active').map(u =>
        <Button key={u.id} title={'Continue as ' + u.name} onPress={() => { setUser(u.id); setTab('Home'); }} />
      )}
    </Card>
    <Card title="Sample registration">
      {applicant && <Badge label={applicant.status} />}
      <Field label="Sample name" value={name} onChangeText={setName} maxLength={60} />
      <Field label="Sample email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="taylor@example.test" maxLength={80} />
      <Button title="Submit application" primary onPress={async () => {
        const result = await change('register', { name, email }, 'Application submitted.');
        if (result) { setApplication(result.id); setName(''); setEmail(''); }
      }} />
    </Card>
  </>;
  const personal = state.events.filter(e => e.userId === user.id);
  const remotelyUsed = Object.values(state.latestPasses).some(p => p.id === pass?.id && p.usedAt);
  const remaining = secondsLeft(pass?.expiresAt, now);
  return <>
    <Title title={tab === 'Home' ? 'Hi, ' + user.name.split(' ')[0] + '.' : tab === 'Pass' ? 'Access QR' : tab === 'Rooms' ? 'Room bookings' : tab}>
      Student workspace
    </Title>
    <Choices values={mobileTabs.map(t => [t, t])} value={tab} onChange={setTab} />
    {tab === 'Home' && <>
      <Card title="Your access pass"><Copy>Book a room, then generate a one-time pass at your entrance.</Copy>
        <Button title="Get access QR" primary onPress={() => setTab('Pass')} />
      </Card>
      <Card title="Recent access"><EventList events={personal.slice(0, 2)} state={state} /></Card>
    </>}
    {tab === 'Rooms' && <>
      <Card title="Available rooms">
        {state.rooms.filter(r => r.book).map(r => <View style={s.list} key={r.id}>
          <Strong>{r.name}</Strong><Copy>{r.number} · {r.capacity} seats</Copy>
          {r.open && user.permissions.includes(r.facility)
            ? <Button title={selectedRoom === r.id ? 'Hide slots' : 'View slots'} onPress={() => setSelectedRoom(selectedRoom === r.id ? null : r.id)} />
            : <Badge label="Unavailable" />}
          {selectedRoom === r.id && r.open && user.permissions.includes(r.facility) && <Row>
            {slots.map(([slot, label]) => {
              const taken = state.bookings.some(b => b.roomId === r.id && b.slot === slot && !b.cancelled);
              return <Button key={slot} title={taken ? label + ' · booked' : 'Reserve ' + label.toLowerCase()} disabled={taken}
                onPress={() => change('booking', { userId, roomId: r.id, slot }, 'Reservation confirmed.')} />;
            })}
          </Row>}
        </View>)}
      </Card>
      <Card title="My bookings">
        {state.bookings.filter(b => b.userId === user.id).map(b => <View style={s.list} key={b.id}>
          <Strong>{state.rooms.find(r => r.id === b.roomId)?.name}</Strong>
          <Copy>{slots.find(([key]) => key === b.slot)?.[1]}</Copy><Badge label={b.cancelled ? 'Cancelled' : 'Confirmed'} />
          {!b.cancelled && <Button title="Cancel booking" onPress={() => change('cancel', { userId, bookingId: b.id }, 'Booking cancelled.')} />}
        </View>)}
      </Card>
    </>}
    {tab === 'Pass' && <>
      <Card title="Choose entrance">
        <Choices values={state.rooms.map(r => [r.id, r.entry])} value={entrance} onChange={id => { setEntrance(id); setPass(null); setBio(false); }} />
        {pass && (remotelyUsed ? <Badge label="Pass used" /> : !user.biometric ? <Badge label="Pass revoked" /> : remaining
          ? <><Qr code={pass.code} /><Strong>Expires in {remaining}s</Strong><Copy selectable>{pass.code}</Copy></>
          : <Badge label="Pass expired" />)}
        {bio ? <>
          <Copy>Choose the outcome for this simulated biometric check.</Copy>
          <Row>
            <Button title="Simulate success" primary onPress={async () => {
              const result = await change('issue', { userId, roomId: entrance, biometric: 'demo-pass' });
              if (result) { setPass(result); setBio(false); }
            }} />
            <Button title="Simulate failure" onPress={() => { setBio(false); notify('Biometric check failed. No new pass issued.'); }} />
            <Button title="Cancel verification" onPress={() => { setBio(false); notify('Biometric check cancelled.'); }} />
          </Row>
        </> : <Button title="Verify & generate QR" primary onPress={() => user.biometric ? setBio(true) : notify('Enable demo biometrics in Profile first.')} />}
      </Card>
      <Card title="Latest entrance result"><EventList events={personal.filter(e => e.roomId === entrance).slice(0, 1)} state={state} /></Card>
    </>}
    {tab === 'History' && <Card title="Access history"><EventList events={personal} state={state} /></Card>}
    {tab === 'Profile' && <Card title={user.name}><Copy>{user.email}</Copy>
      <Strong>Facility permissions</Strong>
      <Copy>{state.facilities.filter(f => user.permissions.includes(f.id)).map(f => f.name).join(', ') || 'No facility permissions assigned.'}</Copy>
      <Button title={user.biometric ? 'Disable demo biometrics' : 'Enable demo biometrics'}
        onPress={() => change('biometric', { userId }, 'Sample device updated.')} />
      <Button title="Sign out" onPress={() => { setUser(null); setPass(null); setBio(false); }} />
    </Card>}
  </>;
}

function Admin({ state, change }) {
  const [entered, setEntered] = useState(false);
  const [tab, setTab] = useState('Overview');
  const [review, setReview] = useState(null);
  const [filter, setFilter] = useState('All');
  const [timing, setTiming] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const draft = timing || state.policy;
  const pending = state.users.filter(u => u.status === 'Pending');
  const approved = state.events.filter(e => e.status === 'Approved').length;
  if (!entered) return <><Title title="Administration console">Manage sample registrations, permissions, bookings, and access decisions.</Title>
    <Card><Button title="Enter admin demo" primary onPress={() => setEntered(true)} /></Card></>;
  return <>
    <Title title={tab === 'Overview' ? 'Access overview' : tab}>Administration console</Title>
    <Choices values={adminTabs.map(t => [t, t])} value={tab} onChange={setTab} />
    {tab === 'Overview' && <>
      <Card title="Demo activity"><Row>
        <Badge label={pending.length + ' pending applications'} /><Badge label={approved + ' approved scans'} />
        <Badge label={(state.events.length - approved) + ' denied scans'} />
      </Row></Card>
      <Card title="Recent access activity"><EventList events={state.events.slice(0, 6)} state={state} /></Card>
    </>}
    {tab === 'Registrations' && <Card title="Sample application queue">
      {state.users.filter(u => u.application).map(u => <View key={u.id} style={s.list}>
        <Row><Strong>{u.name}</Strong><Badge label={u.status} /></Row><Copy>{u.email}</Copy>
        <Button title={review === u.id ? 'Close application' : 'Review ' + u.name} onPress={() => setReview(review === u.id ? null : u.id)} />
        {review === u.id && <><Copy>Synthetic identity record · Campus student application</Copy>
          {u.status === 'Pending' && <Row>
            <Button title="Approve application" primary onPress={() => change('review', { userId: u.id, status: 'Active' }, 'Application approved.')} />
            <Button title="Reject application" onPress={() => change('review', { userId: u.id, status: 'Rejected' }, 'Application rejected.')} />
          </Row>}
        </>}
      </View>)}
    </Card>}
    {tab === 'Accounts & access' && <Card title="Registered accounts">
      {state.users.filter(u => ['Active', 'Suspended'].includes(u.status)).map(u => <View key={u.id} style={s.list}>
        <Row><Strong>{u.name}</Strong><Badge label={u.status} /></Row><Copy>{u.email}</Copy>
        <Row>{state.facilities.map(f =>
          <Button key={f.id} title={(u.permissions.includes(f.id) ? 'Revoke ' : 'Grant ') + f.name}
            onPress={() => change('permission', { userId: u.id, facility: f.id }, 'Facility permission updated.')} />
        )}
          <Button title={u.status === 'Active' ? 'Suspend' : 'Reactivate'} onPress={() => change('account', { userId: u.id }, 'Account status updated.')} />
        </Row>
      </View>)}
    </Card>}
    {tab === 'Facilities & bookings' && <>
      <Card title="Entrances">{state.rooms.map(r => <View key={r.id} style={s.list}>
        <Row><Strong>{r.entry}</Strong><Badge label={r.open ? 'Open' : 'Closed'} /></Row><Copy>{r.name}</Copy>
        <Button title={r.open ? 'Close entrance' : 'Open entrance'} onPress={() => change('room', { roomId: r.id }, 'Entrance availability updated.')} />
      </View>)}</Card>
      <Card title="Reservations">{state.bookings.length ? state.bookings.map(b => <View key={b.id} style={s.list}>
        <Strong>{state.rooms.find(r => r.id === b.roomId)?.name}</Strong>
        <Copy>{state.users.find(u => u.id === b.userId)?.name} · {slots.find(([key]) => key === b.slot)?.[1]}</Copy>
        <Badge label={b.cancelled ? 'Cancelled' : 'Confirmed'} />
      </View>) : <Copy>No room bookings yet.</Copy>}</Card>
    </>}
    {tab === 'Access activity' && <Card title="Door decisions">
      <Choices values={['All', 'Approved', 'Denied', 'Replay'].map(t => [t, t])} value={filter} onChange={setFilter} />
      <EventList state={state} events={state.events.filter(e => filter === 'All' || e.status === filter || e.type === filter)} />
    </Card>}
    {tab === 'Demo policies' && <Card title="Timing rules">
      {Object.entries({ ttl: 'QR lifetime', timeout: 'Verification timeout', unlock: 'Unlock period' }).map(([key, label]) =>
        <Field key={key} label={label + ' (seconds)'} value={String(draft[key])} keyboardType="number-pad"
          onChangeText={value => setTiming({ ...draft, [key]: value })} />
      )}
      <Button title="Save policies" primary onPress={async () => {
        const result = await change('policy', draft, 'Demo policies saved.');
        if (result !== undefined) setTiming(null);
      }} />
    </Card>}
    <Row>
      <Button title={confirmReset ? 'Confirm reset of all sample data' : 'Reset sample data'} onPress={async () => {
        if (!confirmReset) { setConfirmReset(true); return; }
        await change('reset', {}, 'Demo reset.'); setConfirmReset(false);
      }} />
      <Button title="Sign out of admin" onPress={() => { setEntered(false); setConfirmReset(false); }} />
    </Row>
  </>;
}

function Door({ state, change, now, notify, wide }) {
  const [entrance, setEntrance] = useState('atlas');
  const [code, setCode] = useState('');
  const [scenario, setScenario] = useState('normal');
  const [camera, setCamera] = useState(false);
  const scanning = useRef(false);
  const [busy, setBusy] = useState(false);
  const remaining = secondsLeft(state.doors[entrance]?.until, now);
  const events = state.events.filter(e => e.roomId === entrance);
  async function scan(input, option) {
    if (scanning.current) return;
    scanning.current = true;
    setBusy(true);
    setCamera(false);
    const result = await change('scan', { code: input, roomId: entrance, scenario: option });
    if (result) notify(result.status + ' · ' + result.reason);
    scanning.current = false;
    setBusy(false);
  }
  return <><Title title="Door simulator">Observe the access decision and simulated lock state.</Title>
    <View style={wide && s.columns}>
      <View style={s.flex}><Card title="QR reader">
        <Choices values={state.rooms.map(r => [r.id, r.entry])} value={entrance} onChange={id => {
          if (!scanning.current) { setEntrance(id); setCode(''); setCamera(false); }
        }} />
        {camera && <Scanner onScan={input => scan(input, 'normal')} onError={error => { setCamera(false); notify(error); }} />}
        {web && <Button title={camera ? 'Stop camera' : 'Start camera'} disabled={busy} onPress={() => setCamera(!camera)} />}
        <Field label="Demo credential" value={code} onChangeText={setCode} placeholder="Paste or load a sample QR code" autoCapitalize="none" maxLength={160} />
        <Choices values={Object.entries({ normal: 'Normal', timeout: 'Timeout', unreadable: 'Unreadable', mismatch: 'Mismatched response' })} value={scenario} onChange={setScenario} />
        <Row><Button title={busy ? 'Verifying…' : 'Simulate scan'} disabled={busy} primary onPress={() => scan(code, scenario)} />
          <Button title="Use latest pass" disabled={busy} onPress={async () => {
            try {
              const { state: latest } = await loadState();
              const pass = latest.latestPasses[entrance];
              if (pass) setCode(pass.code);
              else notify('Generate a mobile pass for this entrance first.');
            } catch (error) { notify(error.message); }
          }} />
        </Row>
      </Card></View>
      <View style={s.flex}><Card title="Simulated lock">
        <Badge label={remaining ? 'Unlocked' : 'Locked'} />
        <Copy>{remaining ? 'Relocking in ' + remaining + 's' : 'Waiting for a valid approval'}</Copy>
      </Card><Card title="Latest decision"><EventList events={events.slice(0, 1)} state={state} /></Card></View>
    </View>
  </>;
}

function Landing({ go, wide }) {
  return <>
    <View style={[s.hero, wide && s.heroWide]}>
      <View style={s.heroCopy}>
        <Text style={s.kicker}>GATEHOUSE · FINAL YEAR PROJECT</Text>
        <Text accessibilityRole="header" style={s.heroTitle}>Campus access,{'\n'}in your hands.</Text>
        <Text style={s.inverse}>Book a room, verify on your phone, and present a one-time QR at the door.</Text>
        <Row><Button title="Try mobile demo" onPress={() => go('mobile')} /><Button title="Open admin console" onPress={() => go('admin')} /></Row>
      </View>
      <Image accessibilityLabel="Concept image of a campus library entrance" source={require('./assets/campus-entry.webp')}
        resizeMode="cover" style={wide ? s.heroImageWide : s.heroImage} />
    </View>
    <Card title="From booking to entry">
      <Copy>Open the student workspace to book a room. Use the door simulator to verify a pass and review the decision in the administration console.</Copy>
      <Button title="Open door simulator" onPress={() => go('door')} />
    </Card>
  </>;
}

function Workspace() {
  const [route, setRoute] = useState(readRoute);
  const [state, setState] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const revision = useRef(null);
  const noticeTimer = useRef(null);
  const submitting = useRef(false);
  const { width } = useWindowDimensions();
  const accept = useCallback(next => {
    if (next && (revision.current == null || next.revision >= revision.current)) {
      revision.current = next.revision; setState(next);
    }
  }, []);
  const refresh = useCallback(async () => {
    try { const result = await loadState(revision.current); accept(result.state); setFailure(''); }
    catch { setFailure('Cannot reach the Django server. Check the demo API address and connection.'); }
  }, [accept]);
  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 1500);
    const clock = setInterval(() => setNow(Date.now()), 700);
    const navigation = () => setRoute(readRoute());
    if (web) window.addEventListener('hashchange', navigation);
    return () => {
      clearInterval(poll); clearInterval(clock); clearTimeout(noticeTimer.current);
      if (web) window.removeEventListener('hashchange', navigation);
    };
  }, [refresh]);
  function go(page) {
    if (web) location.hash = page;
    setRoute(page);
  }
  function notify(message) {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 5000);
  }
  async function change(action, input, message) {
    if (submitting.current) return undefined;
    submitting.current = true;
    setPending(true);
    try {
      const result = await perform(action, input);
      setNow(Date.now());
      accept(result.state);
      notify(message || '');
      return result.result;
    } catch (error) {
      notify(error.message);
      return undefined;
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return <RequestPending.Provider value={pending}><SafeAreaView style={s.safe}>
    <View style={s.top}><Text style={s.brand}>Gatehouse</Text>{web &&
      <Choices values={tabs} value={route} onChange={go} />}
    </View>
    {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.container, route === 'mobile' && s.mobile]}>
      {failure && route !== 'project' && <Card title="Connection"><Copy>{failure}</Copy><Copy>{apiBase}</Copy><Button title="Retry connection" onPress={refresh} /></Card>}
      {route === 'project' && <Landing go={go} wide={width >= 760} />}
      {route !== 'project' && !state && !failure && <Copy>Connecting to the demo API…</Copy>}
      {state && <>
        <View style={route !== 'mobile' && s.hidden}><Mobile state={state} change={change} now={now} notify={notify} /></View>
        {web && <View style={route !== 'admin' && s.hidden}><Admin state={state} change={change} /></View>}
        {web && route === 'door' && <Door state={state} change={change} now={now} notify={notify} wide={width >= 860} />}
      </>}
    </ScrollView>
  </SafeAreaView></RequestPending.Provider>;
}

export default function App() {
  return <SafeAreaProvider><Workspace /></SafeAreaProvider>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f2f6f1' },
  top: { paddingHorizontal: 18, paddingVertical: 9, gap: 9, alignItems: 'center', justifyContent: 'space-between',
    flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#d1ded3' },
  brand: { fontSize: 22, fontWeight: '800', color: '#153d2d' },
  container: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: 16, paddingBottom: 36 },
  mobile: { maxWidth: 640 },
  heading: { marginVertical: 15, gap: 4 },
  title: { color: '#142b23', fontSize: 32, fontWeight: '800' },
  copy: { fontSize: 15, lineHeight: 22, color: '#4b6156' },
  strong: { fontSize: 15, fontWeight: '700', color: '#1c3529' },
  card: { padding: 16, borderRadius: 13, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d5e1d7', marginVertical: 8, gap: 10 },
  cardTitle: { color: '#1c3529', fontSize: 19, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, maxWidth: '100%' },
  columns: { flexDirection: 'row', gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  button: { alignSelf: 'flex-start', minHeight: 43, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 9,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#c4d8c9', borderRadius: 8 },
  buttonText: { fontSize: 14, fontWeight: '700', color: '#1a4a35' },
  solid: { backgroundColor: green, borderColor: green },
  white: { color: '#fff' },
  disabled: { opacity: 0.52 },
  pressed: { opacity: 0.72 },
  input: { minHeight: 44, paddingHorizontal: 10, borderWidth: 1, borderColor: '#aabfb0', borderRadius: 8, color: '#142b23', fontSize: 16 },
  field: { gap: 5 },
  list: { gap: 5, borderTopWidth: 1, borderTopColor: '#dce6dc', paddingVertical: 10 },
  badge: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 12, paddingVertical: 4, paddingHorizontal: 9, fontSize: 13, fontWeight: '700' },
  good: { backgroundColor: '#dcefe0', color: '#1c5939' }, bad: { backgroundColor: '#f8e5e5', color: '#8e2433' },
  neutral: { backgroundColor: '#e8eee7', color: '#43564b' },
  qr: { alignSelf: 'center', padding: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dce6dc', borderRadius: 8 },
  notice: { padding: 10, paddingHorizontal: 18, color: '#fff', backgroundColor: green, fontWeight: '700' },
  hidden: { display: 'none' },
  hero: { backgroundColor: '#17392b', borderRadius: 15, marginBottom: 12, overflow: 'hidden' },
  heroWide: { flexDirection: 'row', minHeight: 350 },
  heroCopy: { flex: 1, justifyContent: 'center', gap: 16, padding: 25, paddingVertical: 36 },
  heroImage: { width: '100%', height: 230 },
  heroImageWide: { width: '46%', height: 405 },
  kicker: { color: '#c0e4cc', fontSize: 13, letterSpacing: 1.5, fontWeight: '800' },
  heroTitle: { color: '#fff', fontSize: 48, letterSpacing: -2.3, lineHeight: 51, fontWeight: '800' },
  inverse: { color: '#e2f1e8', fontSize: 18, lineHeight: 27 },
});
