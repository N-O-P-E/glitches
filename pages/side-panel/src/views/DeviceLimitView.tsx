// DeviceLimitView.tsx
type Device = { id: string; label: string | null; last_seen_at: string };
type Props = { devices: Device[]; onRemove: (id: string) => void; currentDeviceId: string };
export const DeviceLimitView = ({ devices, onRemove, currentDeviceId }: Props) => (
  <div style={{ padding: 24 }}>
    <h1>Device limit reached (3/3)</h1>
    <p>Sign out of a device to use this one.</p>
    <ul>
      {devices.map(d => (
        <li key={d.id}>
          {d.label ?? 'Unknown'} — last used {new Date(d.last_seen_at).toLocaleDateString()}
          {d.id === currentDeviceId ? <em> (this device)</em> : <button onClick={() => onRemove(d.id)}>Remove</button>}
        </li>
      ))}
    </ul>
  </div>
);
