import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { User } from '../types';

const Login: React.FC = () => {
  const { users, login } = useStore();
  const [selectedUser, setSelectedUser] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUser) {
      login(selectedUser);
    }
  };

  // Group users by role for easier selection in demo
  const groupedUsers = users.reduce<Record<string, User[]>>((acc, user) => {
    const role = user.role;
    if (!acc[role]) acc[role] = [];
    acc[role].push(user);
    return acc;
  }, {});

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-400 to-red-500 p-4">
      <div className="bg-white p-8 rounded-2xl shadow-2xl w-full max-w-md animate-fade-in-up">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-orange-600 mb-2 tracking-wider">TAY GROUP</h1>
          <p className="text-gray-500">نظام إدارة التبادلات الذكي</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">اختر المستخدم (تجريبي)</label>
            <select
              className="w-full p-3 border border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white"
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
            >
              <option value="">-- اختر مستخدم --</option>
              {Object.entries(groupedUsers).map(([role, group]) => (
                <optgroup key={role} label={role}>
                  {(group as User[]).map(u => (
                    <option key={u.id} value={u.username}>{u.name} ({u.role})</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="w-full bg-orange-500 text-white py-3 rounded-lg font-bold hover:bg-orange-600 transition shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
          >
            تسجيل الدخول
          </button>
        </form>
        
        <div className="mt-6 text-center text-xs text-orange-100">
          v1.1.0 - Powered by TAY GROUP AI
        </div>
      </div>
    </div>
  );
};

export default Login;