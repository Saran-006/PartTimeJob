package com.example.payment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class route{

    @GetMapping("/")
    public String r1(){
        return "hello";
    }
}