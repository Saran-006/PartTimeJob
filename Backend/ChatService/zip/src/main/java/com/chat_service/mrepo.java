package com.chat_service;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface mrepo  extends JpaRepository<message,Long> {

     List<message> findByChatid(Long chatid);



}
