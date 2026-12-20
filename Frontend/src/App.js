import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import './App.css';
import BottomNav from './components/BottomNav';
import {
  initialJobDetailResponses,
  initialJobSearchResponse,
} from './data/mockData';
import AccountPage from './pages/AccountPage';
import ApplicantsPage from './pages/ApplicantsPage';
import ChatPage from './pages/ChatPage';
import ChatsPage from './pages/ChatsPage';
import CreateJobPage from './pages/CreateJobPage';
import HomePage from './pages/HomePage';
import JobDetailPage from './pages/JobDetailPage';
import PaymentPage from './pages/PaymentPage';
import StaticInfoPage from './pages/StaticInfoPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HistoryPage from './pages/HistoryPage';
import TransactionPage from './pages/TransactionPage';
import RecruitedJobsPage from './pages/RecruitedJobsPage';
import WorkedJobPage from './pages/WorkedJobPage';
import ProfilePage from './pages/ProfilePage';
import PeoplePage from './pages/PeoplePage';
import TicketsPage from './pages/TicketsPage';
import TicketDetailPage from './pages/TicketDetailPage';
import ProtectedRoute from './components/ProtectedRoute';
import {
  getActiveJobs,
  getJob,
  getJobHistory,
  getMyApplications,
  listJobs,
} from './api/marketService';
import { getCurrentUser, getSession, isSessionValid } from './api/authService';
import { createChatSocket, listChats, markChatRead } from './api/chatService';

function AppLayout() {
  const location = useLocation();
  const [jobs, setJobs] = useState(initialJobSearchResponse.items);
  const [jobDetails, setJobDetails] = useState(initialJobDetailResponses);
  const [profile, setProfile] = useState(() => {
    const session = getSession();
    if (!session?.user) return {
      id: '',
      display_name: '',
      email: '',
      phone: '',
      avatar_url: null,
      headline: '',
      bio: '',
      location: '',
      education: '',
      institution: '',
      experience: '',
      skills: [],
      profile_complete: false,
    };
    return {
      id: session.user.id,
      display_name: session.user.display_name,
      email: session.user.email,
      phone: session.user.phone || '',
      avatar_url: session.user.avatar_url || null,
      headline: session.user.headline || '',
      bio: session.user.bio || '',
      location: session.user.location || '',
      education: session.user.education || '',
      institution: session.user.institution || '',
      experience: session.user.experience || '',
      skills: session.user.skills || [],
      profile_complete: session.user.profile_complete || false,
    };
  });
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState({});
  const [chatsError, setChatsError] = useState('');
  const [chatConnected, setChatConnected] = useState(false);
  const chatClientRef = useRef(null);
  const seenMessageIdsRef = useRef(new Set());
  const conversationsRef = useRef(conversations);
  const pathnameRef = useRef(location.pathname);
  const profileRef = useRef(profile);
  useEffect(() => {
    conversationsRef.current = conversations;
    profileRef.current = profile;
  }, [conversations, profile]);
  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);
  const [searchTerm, setSearchTerm] = useState('');
  const [requestStatuses, setRequestStatuses] = useState({});
  const [selectionResponse, setSelectionResponse] = useState(null);
  const [apiError, setApiError] = useState('');
  const [activeJobs, setActiveJobs] = useState({
    WORKING: { role: 'WORKING', items: [], next_cursor: null },
    RECRUITING: { role: 'RECRUITING', items: [], next_cursor: null },
  });
  const [jobHistory, setJobHistory] = useState({ items: [], next_cursor: null });
  const [applications, setApplications] = useState({ items: [] });
  const conversationIds = conversations.map((conversation) => conversation.id).join(',');

  useEffect(() => {
    let cancelled = false;

    async function loadMarketData() {
      try {
        if (isSessionValid()) {
          try {
            const current = await getCurrentUser();
            if (!cancelled) setProfile((existing) => ({ ...existing, ...current.data.user }));
          } catch {}
        }
        const list = await listJobs({ limit: 50 });
        let working = { role: 'WORKING', items: [], next_cursor: null };
        let recruiting = { role: 'RECRUITING', items: [], next_cursor: null };
        let history = { items: [], next_cursor: null };
        let myApplications = { items: [] };
        if (isSessionValid()) {
          [working, recruiting, history, myApplications] = await Promise.all([
            getActiveJobs('WORKING'),
            getActiveJobs('RECRUITING'),
            getJobHistory(),
            getMyApplications(),
          ]);
        }

        if (cancelled) return;
        const apiJobs = list.items || [];
        setJobs(apiJobs);

        const detailResponses = await Promise.all(
          apiJobs.map(async (summary) => {
            try {
              return await getJob(summary.id, 'WORKER');
            } catch {
              return null;
            }
          }),
        );
        if (!cancelled) {
          setJobDetails(detailResponses.filter(Boolean));
          setActiveJobs({
            WORKING: working,
            RECRUITING: recruiting,
          });
          setJobHistory(history);
          setApplications(myApplications);
          setApiError('');
        }
      } catch (error) {
        if (!cancelled) {
          setApiError(error.message);
        }
      }
    }

    loadMarketData();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadChats() {
      if (!isSessionValid()) {
        setConversations([]);
        setMessages({});
        setChatsError('');
        return;
      }

      try {
        const response = await listChats();
        if (cancelled) return;
        setConversations(response.items || []);
        setChatsError('');
      } catch (error) {
        if (!cancelled) {
          setConversations([]);
          setChatsError(error.message);
        }
      }
    }

    loadChats();
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  const receiveChatMessage = useCallback((message) => {
    if (!message?.id || seenMessageIdsRef.current.has(message.id)) return;
    seenMessageIdsRef.current.add(message.id);

    const userId = getSession()?.user?.id || profileRef.current.id;
    const isCurrentChat = pathnameRef.current === `/chats/${message.chat_id}`;
    const isOwnMessage = message.sender_id === userId;

    setMessages((current) => {
      const currentItems = current[message.chat_id]?.items || [];
      if (currentItems.some((item) => item.id === message.id)) return current;
      return {
        ...current,
        [message.chat_id]: {
          items: [...currentItems, message].sort(
            (left, right) => new Date(left.created_at) - new Date(right.created_at),
          ),
        },
      };
    });
    setConversations((current) => current.map((conversation) => (
      conversation.id === message.chat_id
        ? {
          ...conversation,
          last_message: message,
          unread_count: isCurrentChat || isOwnMessage
            ? 0
            : (conversation.unread_count || 0) + 1,
        }
        : conversation
    )));

    if (isCurrentChat && !isOwnMessage) {
      markChatRead(message.chat_id, message.id).catch((error) => setChatsError(error.message));
    }
  }, []);

  useEffect(() => {
    if (!isSessionValid() || !conversationIds) {
      setChatConnected(false);
      return undefined;
    }

    const client = createChatSocket();
    chatClientRef.current = client;
    const subscriptions = [];
    client.onConnect = () => {
      setChatConnected(true);
      setChatsError('');
      conversationsRef.current.forEach((conversation) => {
        subscriptions.push(
          client.subscribe(`/topic/chats/${conversation.id}`, (frame) => {
            try {
              receiveChatMessage(JSON.parse(frame.body));
            } catch {
              setChatsError('Received an unreadable chat message.');
            }
          }),
        );
      });
    };
    client.onDisconnect = () => setChatConnected(false);
    client.onWebSocketClose = () => setChatConnected(false);
    client.onStompError = (frame) => {
      setChatConnected(false);
      setChatsError(frame.headers.message || 'Chat connection failed.');
    };
    client.onWebSocketError = () => {
      setChatConnected(false);
      setChatsError('Unable to connect to the chat service.');
    };
    client.activate();

    return () => {
      subscriptions.forEach((subscription) => subscription.unsubscribe());
      if (chatClientRef.current === client) chatClientRef.current = null;
      client.deactivate();
      setChatConnected(false);
    };
  }, [conversationIds, receiveChatMessage]);

  const sendChatMessage = useCallback((chatId, text) => {
    const client = chatClientRef.current;
    if (!client?.connected) throw new Error('Chat is reconnecting. Please try again.');
    client.publish({
      destination: `/app/chats/${chatId}/messages`,
      body: JSON.stringify({ text }),
    });
  }, []);

  const clearChatUnread = useCallback((chatId) => {
    setConversations((current) => current.map((conversation) => (
      conversation.id === chatId ? { ...conversation, unread_count: 0 } : conversation
    )));
  }, []);

  const showBottomNav = location.pathname === '/' || location.pathname === '/chats';
  const pageData = {
    apiError,
    chatConnected,
    chatsError,
    clearChatUnread,
    conversations,
    jobHistory,
    applications,
    activeJobs: {
      WORKING: activeJobs.WORKING,
      RECRUITING: activeJobs.RECRUITING,
    },
    jobs,
    jobDetails,
    messages,
    profile,
    requestStatuses,
    searchTerm,
    selectionResponse,
    setJobs,
    setJobDetails,
    setMessages,
    setProfile,
    setRequestStatuses,
    setSearchTerm,
    setSelectionResponse,
    setActiveJobs,
    setApplications,
    setConversations,
    sendChatMessage,
  };

  return (
    <div className="app-shell">
      <Outlet context={pageData} />
      {showBottomNav && <BottomNav />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/profiles/:userId" element={<ProfilePage />} />
          <Route path="/jobs/:jobId" element={<JobDetailPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/jobs/create" element={<CreateJobPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/account/active/recruiting/:jobId" element={<ApplicantsPage />} />
            <Route path="/account/history" element={<HistoryPage />} />
            <Route path="/account/transactions" element={<TransactionPage />} />
            <Route path="/account/recruited" element={<RecruitedJobsPage />} />
            <Route path="/account/tickets" element={<TicketsPage />} />
            <Route path="/account/tickets/:ticketId" element={<TicketDetailPage />} />
            <Route path="/account/worked/:jobId" element={<WorkedJobPage />} />
            <Route path="/chats" element={<ChatsPage />} />
            <Route path="/chats/:chatId" element={<ChatPage />} />
            <Route path="/payments/:paymentId" element={<PaymentPage />} />
          </Route>
          <Route path="/support" element={<StaticInfoPage page="support" />} />
          <Route path="/terms" element={<StaticInfoPage page="terms" />} />
          <Route path="/privacy" element={<StaticInfoPage page="privacy" />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<StaticInfoPage page="not-found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
