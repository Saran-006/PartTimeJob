package com.parttimejob.chatservice;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ChatService {
    private final ChatRepository chatRepository;
    private final MessageRepository messageRepository;
    private final ChatReadRepository chatReadRepository;
    private final RemoteLookupService remoteLookup;

    public ChatService(ChatRepository chatRepository,
                       MessageRepository messageRepository,
                       ChatReadRepository chatReadRepository,
                       RemoteLookupService remoteLookup) {
        this.chatRepository = chatRepository;
        this.messageRepository = messageRepository;
        this.chatReadRepository = chatReadRepository;
        this.remoteLookup = remoteLookup;
    }

    public boolean isParticipant(Chat chat, String userId) {
        return chat.getUserOneId().equals(userId) || chat.getUserTwoId().equals(userId);
    }

    public boolean canAccessChat(String chatId, String userId) {
        return chatRepository.findById(chatId)
                .map(chat -> isParticipant(chat, userId))
                .orElse(false);
    }

    public Chat findChat(String chatId, String userId) {
        Chat chat = chatRepository.findById(chatId).orElseThrow(ChatNotFoundException::new);
        if (!isParticipant(chat, userId)) throw new ForbiddenChatException();
        return chat;
    }

    public List<ChatSummary> listChats(String userId, String authorization) {
        return chatRepository.findForUser(userId).stream()
                .map(chat -> toSummary(chat, userId, authorization))
                .sorted((left, right) -> {
                    Instant leftTime = left.last_message() == null ? left.created_at() : left.last_message().created_at();
                    Instant rightTime = right.last_message() == null ? right.created_at() : right.last_message().created_at();
                    return rightTime.compareTo(leftTime);
                })
                .toList();
    }

    public ChatSummary getChat(String chatId, String userId, String authorization) {
        return toSummary(findChat(chatId, userId), userId, authorization);
    }

    public List<MessageSummary> getMessages(String chatId, String userId, int limit, String before) {
        findChat(chatId, userId);
        int pageSize = Math.min(Math.max(limit, 1), 100);
        Message cursor = before == null || before.isBlank()
                ? null
                : messageRepository.findByIdAndChatId(before, chatId)
                        .orElseThrow(InvalidMessageCursorException::new);
        PageRequest pageRequest = PageRequest.of(0, pageSize);
        List<Message> messages = cursor == null
                ? messageRepository.findLatestForChat(chatId, pageRequest)
                : messageRepository.findLatestBefore(
                        chatId,
                        cursor.getCreatedAt(),
                        cursor.getId(),
                        pageRequest
                );
        return messages.stream()
                .map(this::toMessage)
                .sorted((left, right) -> left.created_at().compareTo(right.created_at()))
                .toList();
    }

    @Transactional
    public MessageSummary saveMessage(String chatId, String senderId, String text) {
        Chat chat = findChat(chatId, senderId);
        if (chat.getExpiresAt().isBefore(Instant.now())) {
            throw new ChatExpiredException();
        }
        String messageId = "msg_" + UUID.randomUUID().toString().replace("-", "");
        Message message = new Message(messageId, chatId, senderId, text.trim());
        message = messageRepository.save(message);
        return toMessage(message);
    }

    @Transactional
    public Map<String, Object> markRead(String chatId, String userId, String requestedMessageId) {
        findChat(chatId, userId);
        Message latest = messageRepository.findTopByChatIdOrderByCreatedAtDescIdDesc(chatId);
        String messageId = requestedMessageId;
        if (messageId == null || messageId.isBlank()) {
            messageId = latest == null ? null : latest.getId();
        } else if (messageRepository.findByIdAndChatId(messageId, chatId).isEmpty()) {
            throw new InvalidMessageCursorException();
        }

        String finalMessageId = messageId;
        ChatRead read = chatReadRepository.findByChatIdAndUserId(chatId, userId)
                .orElseGet(() -> new ChatRead(chatId, userId, finalMessageId));
        read.update(finalMessageId);
        chatReadRepository.save(read);

        List<Message> unread = messageRepository.findUnread(chatId, userId);
        for (Message message : unread) {
            message.markRead();
        }
        messageRepository.saveAll(unread);
        return Map.of("chat_id", chatId, "last_read_message_id", messageId == null ? "" : messageId);
    }

    public Chat createChat(String jobId, String userOneId, String userTwoId, Instant expiresAt) {
        for (Chat existing : chatRepository.findByJobId(jobId)) {
            if (isParticipant(existing, userOneId)
                    && isParticipant(existing, userTwoId)
                    && existing.getJobId().equals(jobId)) {
                return existing;
            }
        }
        String chatId = "chat_" + UUID.randomUUID().toString().replace("-", "");
        return chatRepository.save(new Chat(chatId, jobId, userOneId, userTwoId, expiresAt));
    }

    private ChatSummary toSummary(Chat chat, String userId, String authorization) {
        String otherId = chat.getUserOneId().equals(userId) ? chat.getUserTwoId() : chat.getUserOneId();
        Participant participant = remoteLookup.lookupParticipant(otherId, authorization);
        String jobTitle = remoteLookup.lookupJobTitle(chat.getJobId(), authorization);
        Message latest = messageRepository.findTopByChatIdOrderByCreatedAtDescIdDesc(chat.getId());
        long unread = messageRepository.findUnread(chat.getId(), userId).size();
        String status = chat.getExpiresAt().isAfter(Instant.now()) ? "ACTIVE" : "EXPIRED";
        return new ChatSummary(
                chat.getId(),
                chat.getJobId(),
                jobTitle,
                status,
                chat.getExpiresAt(),
                chat.getCreatedAt(),
                participant,
                latest == null ? null : toMessage(latest),
                unread
        );
    }

    private MessageSummary toMessage(Message message) {
        return new MessageSummary(
                message.getId(),
                message.getChatId(),
                message.getSenderId(),
                message.getText(),
                message.getCreatedAt(),
                message.getReadAt()
        );
    }
}
