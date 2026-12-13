package com.chat_service;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.CrudRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ChatPage {
    private repo r;
    public ChatPage(repo r){
        this.r=r;
    }


    @GetMapping("/new-chat")
    public String start_chat(@RequestBody newRequest req){
        chat ch=new chat();
        ch.setUser1Id(req.user1ID());
        ch.setUser2Id(req.user2ID());
        r.save(ch);
        return "Added into DB";
    }
}
