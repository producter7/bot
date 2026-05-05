import { useState, useEffect } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

function Dashboard() {
  const [stats, setStats] = useState({});
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchStats();
    fetchMembers();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/stats`, { withCredentials: true });
      setStats(response.data);
    } catch (err) {
      console.error('Failed to fetch stats');
    }
  };

  const fetchMembers = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/members`, { withCredentials: true });
      setMembers(response.data);
    } catch (err) {
      console.error('Failed to fetch members');
    }
  };

  const filteredMembers = members.filter(m => 
    m.username?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Security Dashboard</h1>
      
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
        <StatCard title="Total Members" value={stats.total_members} color="blue" />
        <StatCard title="Authorized" value={stats.authorized} color="green" />
        <StatCard title="Pending" value={stats.pending} color="yellow" />
        <StatCard title="Flagged" value={stats.flagged} color="red" />
        <StatCard title="Avg Risk Score" value={`${stats.avg_risk_score}/100`} color="purple" />
      </div>

      {/* Members Table */}
      <div className="bg-gray-800 rounded-lg p-6">
        <input
          type="text"
          placeholder="Search members..."
          className="w-full p-3 mb-4 bg-gray-700 rounded text-white"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left border-b border-gray-700">
                <th className="p-3">User</th>
                <th className="p-3">Account Age</th>
                <th className="p-3">Risk Score</th>
                <th className="p-3">Activity</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map(member => (
                <tr key={member.user_id} className="border-b border-gray-700 hover:bg-gray-750">
                  <td className="p-3 flex items-center gap-3">
                    {member.avatar ? (
                      <img src={`https://cdn.discordapp.com/avatars/${member.user_id}/${member.avatar}.png`} 
                        className="w-10 h-10 rounded-full" alt="" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center">
                        ?
                      </div>
                    )}
                    <span>{member.username}</span>
                  </td>
                  <td className="p-3">
                    {member.created_at ? 
                      `${Math.floor((Date.now() - new Date(member.created_at).getTime()) / (1000 * 60 * 60 * 24))}d ago` 
                      : 'N/A'}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-sm ${
                      member.risk_score > 60 ? 'bg-red-600' : 
                      member.risk_score > 30 ? 'bg-yellow-600' : 'bg-green-600'
                    }`}>
                      {member.risk_score}/100
                    </span>
                  </td>
                  <td className="p-3">{member.last_activity || 'None'}</td>
                  <td className="p-3">
                    {member.is_flagged ? 
                      <span className="text-red-400">⚠️ Flagged</span> : 
                      <span className="text-green-400">✅ Clear</span>}
                  </td>
                  <td className="p-3">
                    <Link to={`/member/${member.user_id}`} 
                      className="text-blue-400 hover:text-blue-300">
                      View Details →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, color }) {
  const colors = {
    blue: 'border-blue-500',
    green: 'border-green-500',
    yellow: 'border-yellow-500',
    red: 'border-red-500',
    purple: 'border-purple-500'
  };

  return (
    <div className={`bg-gray-800 rounded-lg p-6 border-l-4 ${colors[color]}`}>
      <div className="text-gray-400 text-sm">{title}</div>
      <div className="text-2xl font-bold mt-2">{value}</div>
    </div>
  );
}

export default Dashboard;