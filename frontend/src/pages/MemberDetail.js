import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

function MemberDetail() {
  const { userId } = useParams();
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('profile');

  useEffect(() => {
    fetchMemberData();
  }, [userId]);

  const fetchMemberData = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/members/${userId}`, { withCredentials: true });
      setData(response.data);
    } catch (err) {
      console.error('Failed to fetch member data');
    }
  };

  if (!data) return <div className="text-center p-8">Loading...</div>;

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="bg-gray-800 rounded-lg p-6">
        {/* Profile Header */}
        <div className="flex items-center gap-4 mb-6">
          {data.profile?.avatar ? (
            <img src={`https://cdn.discordapp.com/avatars/${userId}/${data.profile.avatar}.png`} 
              className="w-20 h-20 rounded-full" alt="" />
          ) : (
            <div className="w-20 h-20 rounded-full bg-gray-600 flex items-center justify-center text-2xl">
              ?
            </div>
          )}
          <div>
            <h1 className="text-3xl font-bold">{data.profile?.username}</h1>
            <p className="text-gray-400">ID: {userId}</p>
            <span className={`px-3 py-1 rounded-full text-sm mt-2 inline-block ${
              data.profile?.risk_score > 60 ? 'bg-red-600' : 
              data.profile?.risk_score > 30 ? 'bg-yellow-600' : 'bg-green-600'
            }`}>
              Risk Score: {data.profile?.risk_score}/100
            </span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 border-b border-gray-700">
          {['profile', 'servers', 'activity', 'messages', 'flags'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 capitalize ${
                activeTab === tab 
                  ? 'border-b-2 border-blue-500 text-blue-400' 
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-2 gap-4">
            <InfoItem label="Account Created" 
              value={new Date(data.profile?.created_at).toLocaleDateString()} />
            <InfoItem label="Joined Guild" 
              value={data.profile?.joined_at ? new Date(data.profile.joined_at).toLocaleDateString() : 'N/A'} />
            <InfoItem label="Authorized" 
              value={data.profile?.is_authorized ? 'Yes' : 'No'} />
            <InfoItem label="Flagged" 
              value={data.profile?.is_flagged ? 'Yes' : 'No'} />
          </div>
        )}

        {activeTab === 'servers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.guilds?.map(guild => (
              <div key={guild.guild_id} className="bg-gray-700 p-4 rounded">
                <p className="font-semibold">{guild.guild_name}</p>
                <p className="text-sm text-gray-400">{guild.is_owner ? 'Owner' : 'Member'}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="space-y-3">
            {data.activities?.map((activity, i) => (
              <div key={i} className="bg-gray-700 p-4 rounded">
                <p className="font-semibold">{activity.activity_name}</p>
                <p className="text-sm text-gray-400">{activity.activity_type}</p>
                <p className="text-sm text-gray-500">{new Date(activity.recorded_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="space-y-3">
            {data.messages?.map((msg, i) => (
              <div key={i} className="bg-gray-700 p-4 rounded">
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-gray-400">#{msg.channel_name}</span>
                  <span className="text-sm text-gray-500">{new Date(msg.recorded_at).toLocaleString()}</span>
                </div>
                <p>{msg.content}</p>
                {msg.has_flagged_keyword && (
                  <span className="text-red-400 text-sm mt-1 block">⚠️ Flagged content</span>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'flags' && (
          <div className="space-y-3">
            {data.flags?.map((flag, i) => (
              <div key={i} className="bg-red-900/50 border border-red-700 p-4 rounded">
                <p className="font-semibold">Flagged by: {flag.flagged_by}</p>
                <p className="mt-1">{flag.reason}</p>
                <p className="text-sm text-gray-400 mt-2">{new Date(flag.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoItem({ label, value }) {
  return (
    <div className="bg-gray-700 p-4 rounded">
      <p className="text-sm text-gray-400">{label}</p>
      <p className="text-lg mt-1">{value}</p>
    </div>
  );
}

export default MemberDetail;