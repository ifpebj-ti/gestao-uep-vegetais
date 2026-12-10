package com.gestao.uep.domain.canteiro.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = false)
public record ReabrirFichaCampoDTO(
        @NotBlank(message = "Informe a justificativa da reabertura")
        @Size(max = 2000, message = "A justificativa deve ter no máximo 2000 caracteres")
        String justificativa
) {
}
