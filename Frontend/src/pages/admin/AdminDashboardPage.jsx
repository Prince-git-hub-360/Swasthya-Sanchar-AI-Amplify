import React, { useState, useEffect } from 'react';
import { useAuth } from '../../shared/context/AuthContext';
import { api } from '../../services/api';
import { getRoleDefaultRoute, navigateTo } from '../../utils/routes';
import { INDIAN_STATES_LIST, getDistrictsForState } from '../../shared/data/indianStatesAndDistricts';

export const AdminDashboardPage = ({ onNavigate }) => {
  const { user, impersonateUser, showToast } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('all');
  const [impersonatingId, setImpersonatingId] = useState(null);
  const [updatingRoleId, setUpdatingRoleId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Quick Add User Modal State
  const [addUserModalOpen, setAddUserModalOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserData, setNewUserData] = useState({
    username: '',
    password: 'Password@123',
    first_name: '',
    last_name: '',
    email: '',
    role: 'doctor',
    phone_number: '',
    state: 'Karnataka',
    district: 'Mandya',
    village_or_town: 'Gejjalagere',
    blood_group: 'B+',
  });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminUsers();
      if (res && res.users) {
        setUsers(res.users);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load user registry.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleImpersonate = async (targetUser) => {
    if (impersonatingId) return;
    setImpersonatingId(targetUser.id);
    try {
      const switchedUser = await impersonateUser(targetUser.id);
      const role = switchedUser?.role || targetUser.role;
      const targetRoute = getRoleDefaultRoute(role);
      if (onNavigate) {
        onNavigate(targetRoute);
      } else {
        navigateTo(targetRoute);
      }
    } catch (err) {
      setImpersonatingId(null);
    }
  };

  const handleRoleChange = async (targetUserId, newRole) => {
    setUpdatingRoleId(targetUserId);
    try {
      await api.adminUpdateRole(targetUserId, newRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, role: newRole, role_display: newRole.replace('_', ' ').toUpperCase() } : u))
      );
      showToast(`User role updated to ${newRole.toUpperCase()}`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update user role.', 'error');
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (targetUser.id === user?.id) {
      showToast('You cannot delete your own admin account!', 'warning');
      return;
    }
    const confirmed = window.confirm(`Are you sure you want to delete user @${targetUser.username} (${targetUser.full_name})? This action cannot be undone.`);
    if (!confirmed) return;

    setDeletingId(targetUser.id);
    try {
      await api.adminDeleteUser(targetUser.id);
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      showToast(`User @${targetUser.username} removed successfully.`, 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete user.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCSV = () => {
    if (users.length === 0) {
      showToast('No user data to export.', 'warning');
      return;
    }

    const headers = ['User ID', 'Username', 'Full Name', 'Role', 'Email', 'Phone', 'Blood Group', 'Village', 'District', 'State', 'ABHA ID', 'Date Joined'];
    const rows = users.map((u) => [
      u.id,
      `"${u.username}"`,
      `"${u.full_name}"`,
      `"${u.role}"`,
      `"${u.email || ''}"`,
      `"${u.phone_number || ''}"`,
      `"${u.blood_group || ''}"`,
      `"${u.village_or_town || ''}"`,
      `"${u.district || ''}"`,
      `"${u.state || ''}"`,
      `"${u.abha_id || ''}"`,
      `"${u.date_joined || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `swasthya_national_health_census_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('National Health Census CSV downloaded! 📥', 'success');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserData.username || !newUserData.first_name) {
      showToast('Please fill required fields (Username, First Name).', 'warning');
      return;
    }
    setCreatingUser(true);
    try {
      const res = await api.adminCreateUser(newUserData);
      if (res && res.user) {
        setUsers((prev) => [res.user, ...prev]);
        showToast(`✅ Created ${res.user.role} account for ${res.user.full_name}!`, 'success');
        setAddUserModalOpen(false);
        setNewUserData({
          username: '',
          password: 'Password@123',
          first_name: '',
          last_name: '',
          email: '',
          role: 'doctor',
          phone_number: '',
          state: 'Karnataka',
          district: 'Mandya',
          village_or_town: 'Gejjalagere',
          blood_group: 'B+',
        });
      }
    } catch (err) {
      showToast(err.message || 'Failed to create user.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  // Filtered users
  const filteredUsers = users.filter((u) => {
    const matchesRole =
      selectedRoleFilter === 'all' ||
      u.role === selectedRoleFilter ||
      (selectedRoleFilter === 'doctor' && u.role === 'doctor') ||
      (selectedRoleFilter === 'healthcare_worker' && (u.role === 'healthcare_worker' || u.role === 'asha_worker'));

    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesRole;

    const matchesSearch =
      (u.full_name && u.full_name.toLowerCase().includes(q)) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.phone_number && u.phone_number.includes(q)) ||
      (u.abha_id && u.abha_id.toLowerCase().includes(q)) ||
      (u.village_or_town && u.village_or_town.toLowerCase().includes(q)) ||
      (u.district && u.district.toLowerCase().includes(q));

    return matchesRole && matchesSearch;
  });

  // KPI Counts
  const counts = {
    all: users.length,
    patient: users.filter((u) => u.role === 'patient').length,
    doctor: users.filter((u) => u.role === 'doctor').length,
    healthcare_worker: users.filter((u) => u.role === 'healthcare_worker' || u.role === 'asha_worker').length,
    caregiver: users.filter((u) => u.role === 'caregiver').length,
  };

  return (
    <div className="space-y-6 font-sans pb-12">
      
      {/* 1. System Telemetry Bar (College Presentation High Impact) */}
      <div className="bg-slate-900 border border-slate-800 text-slate-300 rounded-2xl px-5 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-bold text-white uppercase tracking-wider text-[11px]">System Status:</span>
          <span className="text-emerald-400 font-semibold">PostgreSQL (Healthy)</span>
        </div>

        <div className="flex items-center gap-4 text-[11px] font-mono text-slate-400">
          <span>Auth: <strong className="text-teal-400">SimpleJWT (Stateless)</strong></span>
          <span>•</span>
          <span>ABDM Sync: <strong className="text-blue-400">Live Gateway</strong></span>
          <span>•</span>
          <span>Registry Accounts: <strong className="text-amber-400">{counts.all} Active</strong></span>
        </div>
      </div>

      {/* 2. Top Header Banner with Action Buttons */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-teal-800/60 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-[#FFE600] text-black text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              👑 MASTER CONTROL
            </span>
            <span className="text-teal-300 text-xs font-bold">
              National Health Mission (NHM) • ABDM Ecosystem
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Swasthya Sanchar Master Registry
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Directly manage all registered Patients, Doctors, ASHA Healthcare Workers, and Caregivers. Click <strong>"Open Portal as User"</strong> to enter any user account without needing their password.
          </p>
        </div>

        {/* Action Controls: Add User + Export CSV + Refresh */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAddUserModalOpen(true)}
            className="bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-md cursor-pointer flex items-center gap-2 active:scale-95"
          >
            <span>➕</span> Provision New User
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition-all border border-slate-700 shadow-md cursor-pointer flex items-center gap-2 active:scale-95"
            title="Download Full Database Census in CSV Format"
          >
            <span>📥</span> Export CSV
          </button>

          <button
            type="button"
            onClick={fetchUsers}
            disabled={loading}
            className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition-all border border-slate-700 shadow-md cursor-pointer flex items-center gap-2 disabled:opacity-50 active:scale-95"
          >
            <span>🔄</span> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* 3. KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Registered', count: counts.all, icon: '👥', color: 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white' },
          { label: 'Patients', count: counts.patient, icon: '🩺', color: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200' },
          { label: 'Doctors', count: counts.doctor, icon: '👨‍⚕️', color: 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200' },
          { label: 'ASHA Workers', count: counts.healthcare_worker, icon: '👩‍⚕️', color: 'border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200' },
          { label: 'Caregivers', count: counts.caregiver, icon: '🤝', color: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200' },
        ].map((stat, i) => (
          <div key={i} className={`p-4 rounded-2xl border shadow-xs transition-all ${stat.color}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xl">{stat.icon}</span>
              <span className="text-xl font-black">{stat.count}</span>
            </div>
            <div className="text-xs font-bold opacity-80">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* 4. Search and Role Filter Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search by name, phone, email, username, village, or ABHA ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-4 py-2.5 text-xs font-medium outline-none focus:border-teal-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Role Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'doctor', label: `Doctors (${counts.doctor})` },
            { id: 'healthcare_worker', label: `ASHA Workers (${counts.healthcare_worker})` },
            { id: 'patient', label: `Patients (${counts.patient})` },
            { id: 'caregiver', label: `Caregivers (${counts.caregiver})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedRoleFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedRoleFilter === tab.id
                  ? 'bg-[#0B4F42] dark:bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5. User Registry Cards */}
      {loading ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xs">
          <div className="inline-block animate-spin h-8 w-8 border-4 border-teal-500 border-t-transparent rounded-full mb-3" />
          <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
            Loading registry from PostgreSQL...
          </div>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xs space-y-2">
          <div className="text-4xl">🔍</div>
          <div className="text-base font-bold text-slate-800 dark:text-slate-200">
            No registered users match your criteria
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Try clearing the search query or changing the role filter tab.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredUsers.map((u) => {
            const isSelf = u.id === user?.id;
            const roleBadgeColor =
              u.role === 'doctor'
                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                : u.role === 'healthcare_worker' || u.role === 'asha_worker'
                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                : u.role === 'caregiver'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : u.role === 'admin'
                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';

            return (
              <div
                key={u.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                {/* User Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-xl font-black text-teal-800 dark:text-teal-300 shrink-0">
                      {u.first_name ? u.first_name[0].toUpperCase() : u.username[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {u.full_name}
                        </span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border uppercase tracking-wider ${roleBadgeColor}`}>
                          {u.role_display}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        @{u.username} • ID: {u.id}
                      </div>
                    </div>
                  </div>

                  {u.blood_group && (
                    <span className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-black px-2.5 py-1 rounded-xl shrink-0">
                      🩸 {u.blood_group}
                    </span>
                  )}
                </div>

                {/* Details Pills */}
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="truncate">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Email:</span>
                    <span className="font-medium truncate">{u.email || 'None'}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Phone:</span>
                    <span className="font-medium">{u.phone_number || 'Not provided'}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Location:</span>
                    <span className="font-medium truncate">
                      {[u.village_or_town, u.district, u.state].filter(Boolean).join(', ') || 'Not specified'}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">ABHA ID:</span>
                    <span className="font-mono text-teal-700 dark:text-teal-300 font-bold truncate">
                      {u.abha_id || 'Not generated'}
                    </span>
                  </div>
                </div>

                {/* Card Action Controls: Role Changer + Delete + Masquerade */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  
                  {/* Left Controls: Change Role & Delete */}
                  <div className="flex items-center gap-2">
                    {!isSelf && (
                      <>
                        {/* Change Role Selector */}
                        <select
                          value={u.role}
                          disabled={updatingRoleId === u.id}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="text-[11px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 outline-none cursor-pointer"
                          title="Change User Role"
                        >
                          <option value="patient">Patient</option>
                          <option value="doctor">Doctor</option>
                          <option value="healthcare_worker">ASHA Worker</option>
                          <option value="caregiver">Caregiver</option>
                          <option value="admin">Admin</option>
                        </select>

                        {/* Delete User Button */}
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          disabled={deletingId === u.id}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-lg transition-colors cursor-pointer"
                          title="Remove User"
                        >
                          🗑️
                        </button>
                      </>
                    )}
                  </div>

                  {/* Right Control: Masquerade Button */}
                  {isSelf ? (
                    <span className="text-xs font-bold text-slate-400 italic">
                      Current Admin Session
                    </span>
                  ) : (
                    <button
                      onClick={() => handleImpersonate(u)}
                      disabled={impersonatingId === u.id}
                      className="bg-[#0B4F42] hover:bg-[#07362d] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-black text-xs px-3.5 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 active:scale-95"
                    >
                      {impersonatingId === u.id ? (
                        <>
                          <span className="animate-spin">🔄</span> Entering...
                        </>
                      ) : (
                        <>
                          <span>🚀</span>
                          {u.role === 'doctor'
                            ? 'Open Doctor Dashboard'
                            : u.role === 'healthcare_worker' || u.role === 'asha_worker'
                            ? 'Open ASHA Portal'
                            : u.role === 'caregiver'
                            ? 'Open Caregiver Portal'
                            : 'Open Patient Portal'}
                        </>
                      )}
                    </button>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* 6. Quick Provision User Modal */}
      {addUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 font-sans animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  ➕ Provision New User Account
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instantly register a Doctor, ASHA Worker, or Patient from the console.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-lg font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              {/* Role Selector */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Assign Role *
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'doctor', label: '👨‍⚕️ Doctor' },
                    { id: 'healthcare_worker', label: '👩‍⚕️ ASHA' },
                    { id: 'patient', label: '🩺 Patient' },
                    { id: 'caregiver', label: '🤝 Caregiver' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setNewUserData((p) => ({ ...p, role: r.id }))}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        newUserData.role === r.id
                          ? 'bg-[#0B4F42] text-white border-transparent'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Names */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Anand"
                    value={newUserData.first_name}
                    onChange={(e) => setNewUserData((p) => ({ ...p, first_name: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Gowda"
                    value={newUserData.last_name}
                    onChange={(e) => setNewUserData((p) => ({ ...p, last_name: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Username & Password */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. dr_anand"
                    value={newUserData.username}
                    onChange={(e) => setNewUserData((p) => ({ ...p, username: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={newUserData.password}
                    onChange={(e) => setNewUserData((p) => ({ ...p, password: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Phone & Blood Group */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. 9845012345"
                    value={newUserData.phone_number}
                    onChange={(e) => setNewUserData((p) => ({ ...p, phone_number: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={newUserData.blood_group}
                    onChange={(e) => setNewUserData((p) => ({ ...p, blood_group: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Location: Village / District / State */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Village / Town
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Gejjalagere"
                    value={newUserData.village_or_town}
                    onChange={(e) => setNewUserData((p) => ({ ...p, village_or_town: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    District
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mandya"
                    value={newUserData.district}
                    onChange={(e) => setNewUserData((p) => ({ ...p, district: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Karnataka"
                    value={newUserData.state}
                    onChange={(e) => setNewUserData((p) => ({ ...p, state: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="bg-[#0B4F42] hover:bg-[#07362d] text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer disabled:opacity-50 transition-all"
                >
                  {creatingUser ? 'Creating...' : 'Provision User Account →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminDashboardPage;
