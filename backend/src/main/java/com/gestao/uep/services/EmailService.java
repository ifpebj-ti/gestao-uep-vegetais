package com.gestao.uep.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Responsavel por enviar os e-mails transacionais de autenticacao.
 */
@Service
public class EmailService {

    private final JavaMailSender mailSender;
    private final String remetente;
    private final String frontendUrl;

    public EmailService(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@belojardim.ifpe.edu.br}") String remetente,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.mailSender = mailSender;
        this.remetente = remetente;
        this.frontendUrl = frontendUrl.replaceAll("/$", "");
    }

    public void enviarConfirmacao(String email, String token) {
        String tokenCodificado = URLEncoder.encode(token, StandardCharsets.UTF_8);
        String link = frontendUrl + "/api/auth/confirmacao#token=" + tokenCodificado;

        SimpleMailMessage mensagem = new SimpleMailMessage();
        mensagem.setFrom(remetente);
        mensagem.setTo(email);
        mensagem.setSubject("Confirme seu acesso ao Terrarium");
        mensagem.setText(""
                + "Ola!\n\n"
                + "Confirme seu e-mail institucional para ativar sua conta no Terrarium:\n\n"
                + link + "\n\n"
                + "Este link expira em 1 hora e so pode ser usado uma vez.\n\n"
                + "Se voce nao solicitou este cadastro, ignore esta mensagem.");

        mailSender.send(mensagem);
    }

    public void enviarConviteProfessor(String email, String token) {
        String link = frontendUrl + "/aceitar-convite?token=" + token;

        SimpleMailMessage mensagem = new SimpleMailMessage();
        mensagem.setFrom(remetente);
        mensagem.setTo(email);
        mensagem.setSubject("Convite para acessar o Terrarium");
        mensagem.setText("Olá!\n\n"
                + "Você recebeu um convite para acessar o Terrarium como professor. "
                + "Defina sua senha para confirmar seu e-mail e ativar sua conta:\n\n"
                + link + "\n\n"
                + "Este link expira em 24 horas e só pode ser usado uma vez.\n\n"
                + "Se você não esperava este convite, ignore esta mensagem.");

        mailSender.send(mensagem);
    }
}
