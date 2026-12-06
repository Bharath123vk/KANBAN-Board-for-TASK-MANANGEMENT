import { LiveTasks } from '../tasks/LiveTasks';
import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useParams, useNavigate } from 'react-router-dom';
import { access, signedIn, signedOut } from './state';

function Feedback({ results }) {
  const error = results.find(result => result.error)?.error;
  return error ? <p role="alert">{error.data?.error?.message || 'Connection failed. Please try again.'}</p> : null;
}

export function SessionPage({ mode }) {
  const dispatch = useDispatch();
  const token = useSelector(state => state.auth.token);
  const [submit, result] = access.useSessionMutation();
  if (token) return <Navigate to="/workspaces" replace />;
  const registering = mode === 'register';
  const title = registering ? 'Create account' : 'Sign in';
  async function onSubmit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const { data } = await submit({ mode, ...fields });
    if (data) dispatch(signedIn(data.token));
  }
  return <main className="access-panel"><h1>{title}</h1><form onSubmit={onSubmit}>
    <label>Email<input name="email" type="email" autoComplete="email" required /></label>
    <label>Password<input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : 1} required /></label>
    <button disabled={result.isLoading}>{title}</button>
  </form><Feedback results={[result]} /><Link to={registering ? '/login' : '/register'}>{registering ? 'Sign in' : 'Create account'}</Link></main>;
}

function MemberPanel({ workspace }) {
  const id = workspace.id;
  const admin = workspace.role === 'Admin';
  const members = access.useMembersQuery(id);
  const sent = access.useSentQuery(id, { skip: !admin });
  const [invite, invitation] = access.useInviteMutation();
  const [edit, change] = access.useEditMemberMutation();
  const [revoke, revocation] = access.useRevokeMutation();
  return <section><h2>{workspace.name}</h2><h3>Members</h3>
    {members.isLoading && <p>Loading members…</p>}
    <ul>{members.currentData?.map(({ user, role }) => <li key={user.id}>
      <span>{user.email} · {role}</span>{admin && user.id !== workspace.ownerId && <>
        <button disabled={change.isLoading} onClick={() => edit({ id, userId:user.id, role:role === 'Admin' ? 'Member' : 'Admin' })}>Make {role === 'Admin' ? 'Member' : 'Admin'}</button>
        <button disabled={change.isLoading} onClick={() => { if (window.confirm('Remove this member?')) edit({ id, userId:user.id }); }}>Remove</button>
      </>}</li>)}</ul>
    {admin && <><form onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const result = await invite({ id, email:new FormData(form).get('email') });
      if (result.data) form.reset();
    }}><label>Registered member’s email<input name="email" type="email" required /></label><button disabled={invitation.isLoading}>Invite member</button></form>
    {!!sent.currentData?.length && <><h3>Pending invitations</h3><ul>{sent.currentData.map(item => <li key={item.id}>{item.email}
      <button onClick={() => revoke({ id, invitationId:item.id })}>Revoke</button></li>)}</ul></>}</>}
    <Feedback results={[members,sent,invitation,change,revocation]} /></section>;
}

export function WorkspacePage() {
  const token = useSelector(state => state.auth.token);
  return token ? <Workspaces /> : <Navigate to="/login" replace />;
}

function Workspaces() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const list = access.useWorkspacesQuery();
  const inbox = access.useInvitationsQuery();
  const [create, creation] = access.useCreateMutation();
  const [accept, acceptance] = access.useAcceptMutation();
  const selected = list.data?.find(w => w.id === id);
  return <main className="access-panel"><header className="flex justify-between"><h1>Workspaces</h1>
    <button onClick={() => dispatch(signedOut())}>Sign out</button></header>
    <form onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const { data } = await create(new FormData(form).get('name'));
      if (data) { form.reset(); navigate('/workspaces/' + data.id); }
    }}><label>Workspace name<input name="name" required maxLength={200} /></label><button disabled={creation.isLoading}>Create workspace</button></form>
    {list.isLoading && <p>Loading workspaces…</p>}
    {list.data?.length === 0 && <p>You have no workspaces yet.</p>}
    <nav aria-label="Workspaces">{list.data?.map(w => <Link key={w.id} to={'/workspaces/'+w.id}>{w.name}</Link>)}</nav>
    {selected && <LiveTasks key={selected.id} workspaceId={selected.id} />}
    {selected && <MemberPanel key={id} workspace={selected} />}
    {id && list.isSuccess && !list.isFetching && !selected && <p>Workspace unavailable.</p>}
    {!!inbox.data?.length && <section><h2>Your invitations</h2>{inbox.data.map(item => <p key={item.id}>{item.workspace?.name ?? item.workspaceId} · {item.role}
      <button disabled={acceptance.isLoading} onClick={() => accept(item.id)}>Accept invitation</button></p>)}</section>}
    <Feedback results={[list,inbox,creation,acceptance]} /></main>;
}
