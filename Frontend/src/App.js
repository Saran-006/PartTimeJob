import { useState } from 'react';
import { BrowserRouter, Route, Routes, Outlet, useLocation } from 'react-router-dom';
import './App.css';
import BottomNav from './components/BottomNav';
import {
  activeJobsByRole,
  conversationListResponse,
  currentUserResponse,
  initialJobDetailResponses,
  initialJobSearchResponse,
  initialMessageHistory,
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

function AppLayout() {
  const location = useLocation();
  const [jobs, setJobs] = useState(initialJobSearchResponse.items);
  const [jobDetails, setJobDetails] = useState(initialJobDetailResponses);
  const [profile, setProfile] = useState(currentUserResponse.user);
  const [searchTerm, setSearchTerm] = useState('');
  const [requestStatuses, setRequestStatuses] = useState({});
  const [messages, setMessages] = useState(initialMessageHistory);
  const [selectionResponse, setSelectionResponse] = useState(null);

  const showBottomNav = location.pathname === '/' || location.pathname === '/chats';
  const knownRecruitingIds = new Set(activeJobsByRole.RECRUITING.items.map((job) => job.job_id));
  const recruitingJobs = [
    ...activeJobsByRole.RECRUITING.items,
    ...jobDetails
      .map((response) => response.job)
      .filter((job) => job.viewer?.is_owner && !knownRecruitingIds.has(job.id))
      .map((job) => ({
        job_id: job.id,
        title: job.title,
        status: job.status,
        request_count: 0,
        pay_amount: job.pay_amount,
        currency: job.currency,
        expires_at: job.expires_at,
      })),
  ];
  const pageData = {
    activeJobs: {
      WORKING: activeJobsByRole.WORKING,
      RECRUITING: { ...activeJobsByRole.RECRUITING, items: recruitingJobs },
    },
    conversations: conversationListResponse.items,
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
          <Route path="/jobs/create" element={<CreateJobPage />} />
          <Route path="/jobs/:jobId" element={<JobDetailPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/account/active/recruiting/:jobId" element={<ApplicantsPage />} />
          <Route path="/chats" element={<ChatsPage />} />
          <Route path="/chats/:chatId" element={<ChatPage />} />
          <Route path="/payments/:paymentId" element={<PaymentPage />} />
          <Route path="/support" element={<StaticInfoPage page="support" />} />
          <Route path="/terms" element={<StaticInfoPage page="terms" />} />
          <Route path="/privacy" element={<StaticInfoPage page="privacy" />} />
          <Route path="*" element={<StaticInfoPage page="not-found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
