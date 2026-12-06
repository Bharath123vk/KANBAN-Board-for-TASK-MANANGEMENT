import { access } from "./state";
import { Feedback } from "../../components/UI";
export function MemberPanel({ workspace }) {
  const id = workspace.id;
  const admin = workspace.role === "Admin";
  const members = access.useMembersQuery(id);
  const sent = access.useSentQuery(id, { skip: !admin });
  const [invite, invitation] = access.useInviteMutation();
  const [edit, change] = access.useEditMemberMutation();
  const [revoke, revocation] = access.useRevokeMutation();
  return (
    <section className="members">
      <h1>Members</h1>
      {members.isLoading && <p>Loading members…</p>}
      <ul>
        {members.currentData?.map(({ user, role }) => (
          <li key={user.id}>
            <span>
              {user.email} · {role}
            </span>
            {admin && user.id !== workspace.ownerId && (
              <>
                <button
                  disabled={change.isLoading}
                  onClick={() =>
                    edit({
                      id,
                      userId: user.id,
                      role: role === "Admin" ? "Member" : "Admin",
                    })
                  }
                >
                  Make {role === "Admin" ? "Member" : "Admin"}
                </button>
                <button
                  disabled={change.isLoading}
                  onClick={() => {
                    if (window.confirm("Remove this member?"))
                      edit({ id, userId: user.id });
                  }}
                >
                  Remove
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {admin && (
        <>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const result = await invite({
                id,
                email: new FormData(form).get("email"),
              });
              if (result.data) form.reset();
            }}
          >
            <label>
              Registered member’s email
              <input name="email" type="email" required />
            </label>
            <button disabled={invitation.isLoading}>Invite member</button>
          </form>
          {!!sent.currentData?.length && (
            <>
              <h3>Pending invitations</h3>
              <ul>
                {sent.currentData.map((item) => (
                  <li key={item.id}>
                    {item.email}
                    <button
                      onClick={() => revoke({ id, invitationId: item.id })}
                    >
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <Feedback results={[members, sent, invitation, change, revocation]} />
    </section>
  );
}
