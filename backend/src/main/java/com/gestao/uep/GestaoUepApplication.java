package com.gestao.uep;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class GestaoUepApplication {

    public static void main(String[] args) {
        SpringApplication.run(GestaoUepApplication.class, args);
    }
}
