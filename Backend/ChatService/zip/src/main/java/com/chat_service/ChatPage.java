package com.chat_service;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.CrudRepository;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
public class ChatPage {
    private repo r;
    private mrepo mr;
    public ChatPage(repo r,mrepo mr){
        this.r=r;
        this.mr=mr;
    }


    @PostMapping("/new-chat")
    public String start_chat(@RequestBody newRequest req){
        chat ch=new chat();
        ch.setUser1Id(req.user1ID());
        ch.setUser2Id(req.user2ID());
        Instant timest=Instant.ofEpochMilli(req.timestamp());
        ch.setTimestamp(timest);
        r.save(ch);
        return "Added into DB";
    }


    @GetMapping("/list-chats")
    public List<chatList> get_chats(@RequestParam long uid){
        List<chatList> ch=r.findchats(uid);
        return ch;
    }

    @PostMapping("/{userid}/{chatid}/new-message")
    public String newmes(@PathVariable Long chatid,@PathVariable Long userid,@RequestBody msg m){
        message ms=new message();
        ms.setChat_id(chatid);
        ms.setContent(m.messg());
        ms.setCreated_at(Instant.now());
        ms.setSender_id(userid);
        mr.save(ms);
        return "message saved";
    }

    @GetMapping("/{chatid}/messages")
    public List<message> messages(@PathVariable Long chatid){
     List<message> l=mr.findByChatid(chatid);
     return l;
    }
}
