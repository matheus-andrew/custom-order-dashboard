export function PicSelect({ roles, initialRole, name = "assignedRole", id }: {
  roles: string[];
  initialRole?: string | null;
  name?: string;
  id?: string;
}) {
  return (
    <select className="input" defaultValue={initialRole ?? ""} id={id} name={name}>
      <option value="">Belum ditentukan</option>
      {initialRole && !roles.includes(initialRole) ? <option>{initialRole}</option> : null}
      {roles.map((role) => <option key={role}>{role}</option>)}
    </select>
  );
}
