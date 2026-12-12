-- Migration aditiva V22: configuracao espacial inicial do terreno da UEP Fruticultura.
-- Utiliza a tabela terrenos_uep criada em V19 (que ja suporta 'olericultura' e 'fruticultura').

INSERT INTO terrenos_uep (
    uep,
    nome_area,
    largura_m,
    comprimento_m,
    origem_x,
    origem_z,
    espacamento_grade_m,
    tipo_formato
) VALUES (
    'fruticultura',
    'UEP Fruticultura - Pomar Experimental',
    160.00,
    135.00,
    0.00,
    0.00,
    1.00,
    'RETANGULAR'
)
ON CONFLICT (uep) DO NOTHING;
