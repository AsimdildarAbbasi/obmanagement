'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { API } from '../../lib/api';
import UserAvatar from '../../components/UserAvatar';

// â”€â”€ Stat Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function StatCard({ icon, label, count, sub, color }) {
  return (
    <div className="bg-white rounded-2xl p-5 flex items-center gap-4 shadow-sm border border-gray-100 flex-1">
      <div className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: color + '18', color }}>
        {icon}
      </div>
      <div>
        <p className="text-3xl font-bold text-gray-800">{count ?? 'â€”'}</p>
        <p className="text-base font-semibold text-gray-600">{label}</p>
        {sub && <p className="text-sm mt-0.5" style={{ color }}>{sub}</p>}
      </div>
    </div>
  );
}

// â”€â”€ Task Row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function TaskRow({ task }) {
  function formatDate(d) {
    if (!d) return '';
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  return (
    <div className="px-6 py-4 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {/* Task title = description (first line) */}
          <p className="text-base font-semibold text-gray-800 truncate">{task.description}</p>
          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-3 mt-1.5">
            {/* OfficeBoy name */}
            <span className="flex items-center gap-1 text-sm text-gray-500">
              <svg width="14" height="14" fill="none" stroke="#9CA3AF" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              {task.officeBoy}
            </span>
            {/* Location */}
            <span className="flex items-center gap-1 text-sm text-gray-500">
              <svg width="14" height="14" fill="none" stroke="#9CA3AF" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              </svg>
              {task.location}
            </span>
            {/* Time */}
            <span className="flex items-center gap-1 text-sm text-gray-500">
              <svg width="14" height="14" fill="none" stroke="#9CA3AF" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {formatDate(task.taskTime)}
            </span>
          </div>
        </div>
        {/* Status badge */}
        <span className="text-sm font-semibold px-2.5 py-1.5 rounded-full shrink-0 bg-[#0C7347]/10 text-[#0C7347]">
          {task.status}
        </span>
      </div>
    </div>
  );
}

// â”€â”€ Main Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function FacultyDashboard() {
  const router = useRouter();

  const [user,       setUser]       = useState(null);
  const [tasks,      setTasks]      = useState([]);
  const [officeBoys, setOfficeBoys] = useState([]);
  const [activeBoys, setActiveBoys] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');

  useEffect(() => {
    // Get logged in user from sessionStorage
    const stored = sessionStorage.getItem('user');
    if (!stored) { router.push('/'); return; }
    const parsed = JSON.parse(stored);
    // Make sure this is Faculty (role 2)
    if (parsed.role !== 2) { router.push('/'); return; }
    setUser(parsed);

    let cancelled = false;

    async function load(initial = false) {
      if (initial) setLoading(true);
      try {
        // 1. Get ALL tasks then filter by faculty name
        //    (no faculty-specific task endpoint active in current controller)
        const taskRes = await fetch(`${API}/api/tasks`);
        if (!taskRes.ok) throw new Error('Tasks API failed');
        const allTasksRaw = await taskRes.json();
        const allTasks = (Array.isArray(allTasksRaw) ? allTasksRaw : []).map(t => ({
          ...t,
          taskId: t.taskId ?? t.TaskId ?? t.id ?? t.Id,
          description: t.description ?? t.Description ?? '',
          status: t.status ?? t.Status ?? '',
          location: t.location ?? t.Location ?? '',
          faculty: t.faculty ?? t.Faculty ?? '',
          officeBoy: t.officeBoy ?? t.OfficeBoy ?? '',
          taskTime: t.taskTime ?? t.TaskTime,
          rating: t.rating ?? t.Rating,
          remarks: t.remarks ?? t.Remarks ?? '',
        }));

        // Filter tasks where faculty name matches logged in user
        const myTasks = allTasks.filter(
          t => t.faculty?.toLowerCase() === parsed.name?.toLowerCase()
        );
        if (!cancelled) setTasks(myTasks);

        // 2. Get OfficeBoys on this faculty's floor
        const obRes = await fetch(`${API}/api/tasks/byfaculty/${parsed.id}`);
        if (obRes.ok) {
          const obJson = await obRes.json();
          if (!cancelled) setOfficeBoys(Array.isArray(obJson) ? obJson : []);
        }

        // 3. Get Active OfficeBoys tracking info
        const activeRes = await fetch(`${API}/api/tasks/active-for-faculty/${parsed.id}`);
        if (activeRes.ok) {
          const activeJson = await activeRes.json();
          if (!cancelled) setActiveBoys(Array.isArray(activeJson) ? activeJson : []);
        }
      } catch (e) {
        if (!cancelled && initial) {
          setError('Could not load dashboard. Make sure the API is running.');
        }
      } finally {
        if (!cancelled && initial) setLoading(false);
      }
    }

    load(true);
    const timer = setInterval(() => load(false), 15000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Compute stats from filtered tasks
  const totalTasks     = tasks.length;
  const pendingTasks   = tasks.filter(t => t.status === 'Pending').length;
  const completedTasks = tasks.filter(t => t.status === 'Completed').length;
  const obCount        = officeBoys.length;
  const activeByOfficeBoyId = new Map(activeBoys.map((ab) => [Number(ab.officeBoyId), ab]));

  // Last name only for welcome message (e.g. "Khan" from "Prof. Imran Khan")
  const firstName = user?.name?.split(' ').slice(-1)[0] ?? '';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-10 h-10 border-4 border-[#0C7347] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8">

      {/* â”€â”€ Page title â”€â”€ */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <h1 className="text-3xl font-extrabold text-gray-800">Dashboard</h1>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem('demoMode', '1');
            router.push('/faculty/geofence-demo');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm hover:opacity-95"
          style={{ backgroundColor: '#0C7347' }}
        >
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4" />
          </svg>
          Geofence Demo
        </button>
      </div>

      {/* â”€â”€ Welcome + stat cards â”€â”€ */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Welcome, {firstName}</h2>
        <p className="text-base text-gray-500 mt-1 mb-5">Here's your task overview for today</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            color="#0C7347"
            label="Total Tasks"
            count={totalTasks}
            icon={
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            }
          />
          <StatCard
            color="#0C7347"
            label="Pending"
            count={pendingTasks}
            icon={
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            }
          />
          <StatCard
            color="#0C7347"
            label="Completed"
            count={completedTasks}
            icon={
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            }
          />
          <StatCard
            color="#0C7347"
            label="Office Boys"
            count={obCount}
            sub="On your floor"
            icon={
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M17 20H7a2 2 0 01-2-2v-1a5 5 0 015-5h4a5 5 0 015 5v1a2 2 0 01-2 2zM12 11a4 4 0 100-8 4 4 0 000 8z" />
              </svg>
            }
          />
        </div>
      </div>

      {/* â”€â”€ Assigned Office Boys â”€â”€ */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800">Assigned Office Boys</h2>
            <p className="text-sm text-gray-500 mt-1">Current location updates automatically when a task starts.</p>
          </div>
        </div>

        {officeBoys.length === 0 ? (
          <p className="text-sm text-gray-400 py-4">No office boys assigned to your floor.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {officeBoys.map((ob) => {
              const active = activeByOfficeBoyId.get(Number(ob.id));
              const locationText = active?.currentLocationName
                ? `Currently at ${active.currentLocationName}`
                : 'Available';

              return (
                <div key={ob.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar name={ob.name} imageUrl={ob.profileImageUrl} size={44} />
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800">{ob.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{ob.officeName || ob.floor || 'Assigned office boy'}</p>
                      <p className={`text-sm mt-1 flex items-center gap-1 ${active ? 'text-[#0C7347] font-semibold' : 'text-gray-500'}`}>
                        <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span className="truncate">{locationText}</span>
                      </p>
                      {active?.description && (
                        <p className="text-xs text-gray-400 mt-1 truncate">Task: {active.description}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => router.push(`/faculty/assign-task?officeBoyId=${ob.id}`)}
                    className="w-full sm:w-auto shrink-0 px-4 py-2 rounded-xl text-sm font-semibold text-white"
                    style={{ backgroundColor: '#0C7347' }}
                  >
                    Assign Task
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
{/* 
      â”€â”€ Recent Tasks â”€â”€
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-700">Recent Tasks</h3>
          <button
            onClick={() => router.push('/faculty/tasks')}
            className="text-sm font-semibold hover:underline"
            style={{ color: '#0C7347' }}>
            View all
          </button>
        </div>

        {tasks.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-gray-400 text-base mb-3">No tasks assigned yet</p>
            <button
              onClick={() => router.push('/faculty/assign-task')}
              className="text-base font-semibold px-5 py-2 rounded-xl text-white"
              style={{ backgroundColor: '#0C7347' }}>
              Assign First Task
            </button>
          </div>
        ) : (
          // Show latest 5 tasks
          tasks.slice(0, 5).map((t) => (
            <TaskRow key={t.taskId} task={t} />
          ))
        )}
      </div> */}

    </div>
  );
}
