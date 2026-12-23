package com.notificacion;

import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

public class EnviadorEmail implements EnviadorNotificacion {

    private final JavaMailSender mailSender;
    private final String remitente;

    public EnviadorEmail(JavaMailSender mailSender, String remitente) {
        this.mailSender = mailSender;
        this.remitente = remitente;
    }

    @Override
    public CanalNotificacion canal() {
        return CanalNotificacion.EMAIL;
    }

    @Override
    public String nombre() {
        return "SMTP";
    }

    @Override
    public void enviar(String destino, MensajeNotificacion mensaje) {
        SimpleMailMessage mail = new SimpleMailMessage();
        mail.setFrom(remitente);
        mail.setTo(destino);
        mail.setSubject(mensaje.asunto());
        mail.setText(mensaje.texto());
        mailSender.send(mail);
    }
}
