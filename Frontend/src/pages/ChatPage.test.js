import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import ChatPage from './ChatPage';
import { getChat, getChatMessages, markChatRead } from '../api/chatService';

jest.mock('../api/chatService', () => ({
  getChat: jest.fn(),
  getChatMessages: jest.fn(),
  markChatRead: jest.fn(),
}));

const sendChatMessage = jest.fn();
const clearChatUnread = jest.fn();

function ChatTestLayout() {
  const [messages, setMessages] = useState({});
  return (
    <Outlet context={{
      chatConnected: true,
      chatsError: '',
      clearChatUnread,
      conversations: [],
      messages,
      profile: { id: 'user-one' },
      sendChatMessage,
      setMessages,
    }} />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  getChat.mockResolvedValue({
    chat: {
      id: 'chat-one',
      job_id: 'job-one',
      job_title: 'Flyer design',
      status: 'ACTIVE',
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      participant: { id: 'user-two', display_name: 'Sam Lee', avatar_url: null },
    },
  });
  getChatMessages.mockResolvedValue({
    items: [{
      id: 'message-one',
      chat_id: 'chat-one',
      sender_id: 'user-two',
      text: 'Here is the brief.',
      created_at: '2026-01-01T10:00:00Z',
      read_at: null,
    }],
  });
  markChatRead.mockResolvedValue({});
});

test('loads history, marks it read, and sends through the chat service', async () => {
  render(
    <MemoryRouter initialEntries={['/chats/chat-one']}>
      <Routes>
        <Route element={<ChatTestLayout />}>
          <Route path="/chats/:chatId" element={<ChatPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByText('Here is the brief.')).toBeInTheDocument();
  expect(screen.getByText('Expires in 2h')).toBeInTheDocument();
  await waitFor(() => expect(markChatRead).toHaveBeenCalledWith('chat-one', 'message-one'));

  fireEvent.change(screen.getByLabelText('Write a message'), {
    target: { value: 'Thanks, Sam!' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

  expect(sendChatMessage).toHaveBeenCalledWith('chat-one', 'Thanks, Sam!');
});
