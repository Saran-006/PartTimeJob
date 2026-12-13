package com.chat_service;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ChatPage {

    @GetMapping("/")
    public String st(){
        return "Service running";
    }
}
