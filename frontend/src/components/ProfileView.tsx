import type { ProfileViewProps } from "../lib/types";

export function ProfileView({ currentUser }: ProfileViewProps) {
  return (
    <div className="profilePanel">
      <p className="eyebrow">Profile</p>
      <h1 className="authTitle">Your account</h1>
      <dl className="profileList">
        <div>
          <dt>Email</dt>
          <dd>{currentUser.email}</dd>
        </div>
        <div>
          <dt>Full name</dt>
          <dd>{currentUser.full_name || "Not set"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{currentUser.is_active ? "Active" : "Inactive"}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{new Date(currentUser.created_at).toLocaleString()}</dd>
        </div>
      </dl>
    </div>
  );
}
