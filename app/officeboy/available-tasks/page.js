'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import { API } from '../../lib/api';
import UserAvatar from '../../components/UserAvatar';

// Leaflet components must be client-side only in Next.js
const MapContainer = dynamic(() => import('react-leaflet').then((m) => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then((m) => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then((m) => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then((m) => m.Popup), { ssr: false });

const BRAND = '#0C7347';

/* ---------- helpers ---------- */

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function hasCoords(t) {
  return (
    t.latitude !== null && t.latitude !== undefined &&
    t.longitude !== null && t.longitude !== undefined &&
    !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude))
  );
}

// "Due in 2h 10m" / "Overdue by 35m" — returns { text, tone }
function dueInfo(taskTime) {
  if (!taskTime) return null;
  const diffMin = Math.round((new Date(taskTime).getTime() - Date.now()) / 60000);
  if (isNaN(diffMin)) return null;
  const abs = Math.abs(diffMin);
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const mins = abs % 60;
  const span = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  if (diffMin < 0) return { text: `Overdue by ${span}`, tone: 'red' };
  if (diffMin <= 60) return { text: `Due in ${span}`, tone: 'amber' };
  return { text: `Due in ${span}`, tone: 'green' };
}

const TONES = {
  red: 'bg-red-50 text-red-700 border-red-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
};

/* ---------- small icons ---------- */

const Icon = ({ d, size = 16, color = '#6B7280' }) => (
  <svg width={size} height={size} fill="none" stroke={color} strokeWidth="2" viewBox="0 0 24 24" className="shrink-0">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const ICONS = {
  pin: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  clip: 'M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13',
  note: 'M7 8h10M7 12h6m-6 4h10M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  route: 'M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7',
  play: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z',
  check: 'M5 13l4 4L19 7',
};

/* ---------- task card ---------- */

function TaskCard({ task, onStart, onComplete }) {
  const [showMap, setShowMap] = useState(false);
  const [busy, setBusy] = useState(false);

  const inProgress = task.status === 'In Progress';
  const due = dueInfo(task.taskTime);
  const mapReady = hasCoords(task);

  async function run(fn) {
    setBusy(true);
    await fn(task.taskId);
    setBusy(false);
  }

  return (
    <article className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex">
      {/* status stripe */}
      <div className="w-1.5 shrink-0" style={{ backgroundColor: inProgress ? BRAND : '#F59E0B' }} />

      <div className="flex-1 min-w-0 p-5">
        {/* Row 1: assigned by + chips */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar name={task.assignedBy} imageUrl={task.assignedByImageUrl} size={40} />
            <div className="min-w-0">
              <p className="text-xs text-gray-400 leading-tight">Assigned by</p>
              <p className="text-sm font-semibold text-gray-800 truncate">
                {task.assignedBy || 'Faculty member'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                inProgress ? 'bg-[#0C7347]/10 text-[#0C7347]' : 'bg-amber-100 text-amber-700'
              }`}
            >
              {inProgress ? 'In progress' : 'Pending'}
            </span>
            {task.isOutsideCampus && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-100 text-orange-700">
                Outside campus
              </span>
            )}
            {task.tripTaskCount > 1 && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                Trip: {task.tripTaskCount} tasks
              </span>
            )}
          </div>
        </div>

        {/* Row 2: description */}
        <h3 className="text-base font-semibold text-gray-900 leading-snug break-words mb-1">
          {task.description || 'Untitled task'}
        </h3>

        {/* Remarks */}
        {task.remarks && (
          <div className="mt-3 flex gap-2 rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
            <Icon d={ICONS.note} size={15} color="#9CA3AF" />
            <p className="text-xs text-gray-600 leading-relaxed break-words">{task.remarks}</p>
          </div>
        )}

        {/* Row 3: details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <div className="flex items-start gap-2.5 rounded-xl bg-gray-50 px-3 py-2.5">
            <Icon d={ICONS.pin} size={16} color={BRAND} />
            <div className="min-w-0">
              <p className="text-[11px] text-gray-400 leading-tight">Go to</p>
              <p className="text-sm font-medium text-gray-800 break-words">{task.location || 'Not specified'}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-gray-50 px-3 py-2.5">
            <Icon d={ICONS.clock} size={16} color={BRAND} />
            <div className="min-w-0">
              <p className="text-[11px] text-gray-400 leading-tight">Scheduled for</p>
              <p className="text-sm font-medium text-gray-800">{formatDate(task.taskTime) || 'No time set'}</p>
              {due && (
                <span className={`inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${TONES[due.tone]}`}>
                  {due.text}
                </span>
              )}
            </div>
          </div>

          {task.currentLocationName && (
            <div className="flex items-start gap-2.5 rounded-xl bg-gray-50 px-3 py-2.5 sm:col-span-2">
              <Icon d={ICONS.route} size={16} color={BRAND} />
              <div className="min-w-0">
                <p className="text-[11px] text-gray-400 leading-tight">From</p>
                <p className="text-sm font-medium text-gray-800 break-words">{task.currentLocationName}</p>
              </div>
            </div>
          )}
        </div>

        {/* Attachments */}
        {task.attachments.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-gray-500 mb-2">
              Attachments ({task.attachments.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {task.attachments.map((a) => (
                <a
                  key={a.id}
                  href={`${API}${a.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 max-w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-[#0C7347] hover:text-[#0C7347] transition-colors"
                >
                  <Icon d={ICONS.clip} size={13} color="currentColor" />
                  <span className="truncate max-w-[180px]">{a.fileName}</span>
                  <span className="text-gray-400 font-normal shrink-0">{formatBytes(a.sizeBytes)}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Map (collapsed by default) */}
        <div className="mt-4">
          {mapReady ? (
            <>
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                className="text-xs font-semibold text-[#0C7347] hover:underline"
              >
                {showMap ? 'Hide map' : 'Show location on map'}
              </button>

              {showMap && (
                <div className="mt-2 rounded-xl overflow-hidden border border-gray-200">
                  <div className="h-48 w-full relative z-0">
                    <MapContainer
                      key={`${task.taskId}-${task.latitude}-${task.longitude}`}
                      center={[Number(task.latitude), Number(task.longitude)]}
                      zoom={17}
                      scrollWheelZoom={false}
                      className="h-full w-full z-0"
                    >
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      <Marker position={[Number(task.latitude), Number(task.longitude)]}>
                        <Popup><strong>{task.location}</strong></Popup>
                      </Marker>
                    </MapContainer>
                  </div>
                  <div className="px-3 py-2 bg-white text-[11px] text-gray-500 border-t border-gray-100 flex items-center justify-between">
                    <span>{Number(task.latitude).toFixed(5)}, {Number(task.longitude).toFixed(5)}</span>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${task.latitude},${task.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#0C7347] hover:underline"
                    >
                      Get directions
                    </a>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-400">No map coordinates saved for this location</p>
          )}
        </div>

        {/* Action */}
        <div className="mt-5 pt-4 border-t border-gray-100">
          <button
            onClick={() => run(inProgress ? onComplete : onStart)}
            disabled={busy}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60 transition-opacity"
            style={{ backgroundColor: BRAND }}
          >
            <Icon d={inProgress ? ICONS.check : ICONS.play} size={16} color="#fff" />
            {busy ? 'Please wait...' : inProgress ? 'Mark complete' : 'Start task'}
          </button>
        </div>
      </div>
    </article>
  );
}

/* ---------- page ---------- */

export default function AvailableTasksPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [geofence, setGeofence] = useState(null);

  useEffect(() => {
    const stored = sessionStorage.getItem('user');
    if (!stored) { router.push('/'); return; }
    const parsed = JSON.parse(stored);
    if (parsed.role !== 1) { router.push('/'); return; }
    setUser(parsed);
    fetchTasks(parsed.id);
    fetchGeofence();

    // Keep the task list fresh while the page is open.
    const timer = setInterval(() => fetchTasks(parsed.id), 30000);
    return () => clearInterval(timer);
  }, []);

  // Marker icon fix
  useEffect(() => {
    if (typeof window === 'undefined') return;
    import('leaflet').then((L) => {
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: '/images/leaflet/marker-icon-2x.png',
        iconUrl: '/images/leaflet/marker-icon.png',
        shadowUrl: '/images/leaflet/marker-shadow.png',
      });
    });
  }, []);

  async function fetchTasks(id) {
    try {
      const res = await fetch(`${API}/api/officeboy/${id}/tasks`);
      const text = await res.text();
      const json = text ? JSON.parse(text) : [];
      const normalized = (Array.isArray(json) ? json : []).map((t) => ({
        ...t,
        taskId: t.taskId ?? t.TaskId ?? t.id ?? t.Id,
        description: t.description ?? t.Description ?? '',
        status: t.status ?? t.Status ?? '',
        location: t.location ?? t.Location ?? '',
        latitude: t.latitude ?? t.Latitude,
        longitude: t.longitude ?? t.Longitude,
        assignedBy: t.assignedBy ?? t.AssignedBy ?? '',
        assignedByImageUrl: t.assignedByImageUrl ?? t.AssignedByImageUrl ?? null,
        taskTime: t.taskTime ?? t.TaskTime,
        rating: t.rating ?? t.Rating,
        remarks: t.remarks ?? t.Remarks ?? '',
        isOutsideCampus: t.isOutsideCampus ?? t.IsOutsideCampus ?? false,
        isGeofenceTask: t.isGeofenceTask ?? t.IsGeofenceTask ?? false,
        destinationLatitude: t.destinationLatitude ?? t.DestinationLatitude ?? null,
        destinationLongitude: t.destinationLongitude ?? t.DestinationLongitude ?? null,
        tripId: t.tripId ?? t.TripId ?? null,
        tripTaskCount: t.tripTaskCount ?? t.TripTaskCount ?? 0,
        attachments: Array.isArray(t.attachments) ? t.attachments : [],
        currentLocationId: t.currentLocationId ?? t.CurrentLocationId,
        currentLocationName: t.currentLocationName ?? t.CurrentLocationName,
      }));
      setTasks(normalized.filter((t) => t.status === 'Pending' || t.status === 'In Progress'));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleComplete(taskId) {
    try {
      await fetch(`${API}/api/tasks/${taskId}/complete`, { method: 'PUT' });
      await fetchTasks(user.id);
    } catch (e) {
      console.error(e);
    }
  }

  async function handleStart(taskId) {
    try {
      await fetch(`${API}/api/tasks/${taskId}/start`, { method: 'PUT' });
      await fetchTasks(user.id);
    } catch (e) {
      console.error(e);
    }
  }

  async function fetchGeofence() {
    try {
      const res = await fetch(`${API}/api/geofencetasks/geofences`);
      const json = await res.json().catch(() => []);
      const list = Array.isArray(json) ? json : [];
      const biit = list.find((g) => String(g.name || '').toLowerCase().includes('biit')) || list[0] || null;
      setGeofence(biit);
    } catch (e) {
      console.error(e);
    }
  }

  async function handleReportOutside(taskId, point) {
    try {
      const res = await fetch(`${API}/api/tasks/${taskId}/report-outside-building`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officeBoyAccountId: user.id, latitude: point.lat, longitude: point.lng }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return json.message || 'Could not send notification.';
      return json.message || (json.notified ? 'Faculty notified.' : 'Not outside building.');
    } catch (e) {
      console.error(e);
      return 'Could not send notification.';
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-[#0C7347] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const pendingCount = tasks.filter((t) => t.status === 'Pending').length;
  const activeCount = tasks.filter((t) => t.status === 'In Progress').length;

  // In-progress tasks first, then by scheduled time
  const sorted = [...tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'In Progress' ? -1 : 1;
    return new Date(a.taskTime || 0) - new Date(b.taskTime || 0);
  });

  return (
    <div className="p-4 sm:p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 max-w-2xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Available tasks</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {tasks.length === 0
              ? 'Nothing assigned right now'
              : `${pendingCount} pending, ${activeCount} in progress`}
          </p>
        </div>
        <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center shadow-sm">
          <Icon d={ICONS.bell} size={18} />
        </div>
      </div>

      {/* Task list */}
      <div className="flex flex-col gap-4 max-w-2xl">
        {sorted.length === 0 ? (
          <div className="bg-white rounded-2xl py-14 px-6 text-center shadow-sm border border-gray-100">
            <p className="text-gray-700 text-sm font-semibold">No available tasks</p>
            <p className="text-gray-400 text-xs mt-1">New tasks from faculty will show up here automatically.</p>
          </div>
        ) : (
          sorted.map((task) => (
            <TaskCard key={task.taskId} task={task} onStart={handleStart} onComplete={handleComplete} onReportOutside={handleReportOutside} geofence={geofence} />
          ))
        )}
      </div>
    </div>
  );
}