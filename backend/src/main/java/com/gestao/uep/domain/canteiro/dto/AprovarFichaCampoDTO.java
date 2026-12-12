package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = false)
public record AprovarFichaCampoDTO(
        @NotBlank(message = "Informe o parecer da ficha")
        @Size(max = 2000, message = "O parecer deve ter no máximo 2000 caracteres")
        String parecer
) {
}
