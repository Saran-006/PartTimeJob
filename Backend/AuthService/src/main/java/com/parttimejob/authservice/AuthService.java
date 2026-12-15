package com.parttimejob.authservice;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
public class AuthService {
    private final UserRepository userRepository;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public AuthService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public boolean register(User user) {
        user.setEmail(user.getEmail().trim().toLowerCase(Locale.ROOT));
        if (userRepository.existsByEmail(user.getEmail())) {
            return false;
        }

        user.setId(null);
        user.setName(user.getName().trim());
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        userRepository.save(user);
        return true;
    }

    public boolean login(User user) {
        return userRepository.findByEmail(user.getEmail().trim().toLowerCase(Locale.ROOT))
                .map(savedUser -> passwordEncoder.matches(user.getPassword(), savedUser.getPassword()))
                .orElse(false);
    }
}
