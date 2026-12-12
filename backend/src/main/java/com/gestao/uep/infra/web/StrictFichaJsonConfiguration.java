package com.gestao.uep.infra.web;

import com.gestao.uep.domain.canteiro.dto.AprovarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.AtualizarFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.DevolverFichaCampoDTO;
import com.gestao.uep.domain.canteiro.dto.ReabrirFichaCampoDTO;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.ResolvableType;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverters;
import org.springframework.http.converter.json.JacksonJsonHttpMessageConverter;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.util.Set;

/**
 * Aplica desserialização JSON estrita (rejeita campos desconhecidos e chaves duplicadas)
 * exclusivamente nos DTOs sensíveis da ficha de campo, sem alterar contratos de outros endpoints.
 */
@Configuration
public class StrictFichaJsonConfiguration implements WebMvcConfigurer {

    private static final Set<Class<?>> DTOS_ESTRITOS = Set.of(
            AtualizarFichaCampoDTO.class,
            AprovarFichaCampoDTO.class,
            DevolverFichaCampoDTO.class,
            ReabrirFichaCampoDTO.class
    );

    public static JacksonJsonHttpMessageConverter strictConverter() {
        JsonMapper mapper = JsonMapper.builder()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                .build();
        return new JacksonJsonHttpMessageConverter(mapper) {
            @Override
            public boolean canRead(Class<?> clazz, MediaType mediaType) {
                return DTOS_ESTRITOS.contains(clazz) && super.canRead(clazz, mediaType);
            }

            @Override
            public boolean canRead(ResolvableType type, MediaType mediaType) {
                Class<?> resolved = type.resolve();
                return resolved != null
                        && DTOS_ESTRITOS.contains(resolved)
                        && super.canRead(type, mediaType);
            }

            @Override
            public boolean canWrite(Class<?> clazz, MediaType mediaType) {
                return false;
            }

            @Override
            public boolean canWrite(ResolvableType targetType, Class<?> valueClass, MediaType mediaType) {
                return false;
            }
        };
    }

    @Override
    public void configureMessageConverters(HttpMessageConverters.ServerBuilder builder) {
        builder.addCustomConverter(strictConverter());
    }
}
