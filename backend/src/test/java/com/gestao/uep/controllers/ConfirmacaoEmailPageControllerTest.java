package com.gestao.uep.controllers;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ConfirmacaoEmailPageControllerTest {

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new ConfirmacaoEmailPageController()).build();

    @Test
    void servePaginaComCspRestritivaESemCache() throws Exception {
        mvc.perform(get("/api/auth/confirmacao"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'none'; "
                                + "base-uri 'none'; frame-ancestors 'none'"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(content().string(org.hamcrest.Matchers.containsString(
                        "<script src=\"/api/auth/confirmacao-script\" defer></script>")));
    }

    @Test
    void serveScriptQueRemoveTokenAntesDePostEExigeEnvioExplicito() throws Exception {
        String script = mvc.perform(get("/api/auth/confirmacao-script"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("application/javascript"))
                .andReturn().getResponse().getContentAsString();

        int limpaUrl = script.indexOf("window.history.replaceState");
        int registraEnvio = script.indexOf("form.addEventListener('submit'");
        int confirmaPorPost = script.indexOf("fetch('/api/auth/confirmar-email'");
        org.assertj.core.api.Assertions.assertThat(limpaUrl).isGreaterThanOrEqualTo(0);
        org.assertj.core.api.Assertions.assertThat(registraEnvio).isGreaterThan(limpaUrl);
        org.assertj.core.api.Assertions.assertThat(confirmaPorPost).isGreaterThan(registraEnvio);
        org.assertj.core.api.Assertions.assertThat(script)
                .contains("fetch('/api/auth/csrf'")
                .contains("credentials: 'same-origin'")
                .contains("JSON.stringify({ token })");
    }
}
