package com.gestao.uep.services;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import org.springframework.stereotype.Service;

@Service
public class QrCodeSvgService {

    public String gerar(String conteudo) {
        try {
            BitMatrix matriz = new QRCodeWriter().encode(conteudo, BarcodeFormat.QR_CODE, 0, 0);
            int tamanho = matriz.getWidth();
            StringBuilder caminho = new StringBuilder();
            for (int y = 0; y < tamanho; y++) {
                for (int x = 0; x < tamanho; x++) {
                    if (matriz.get(x, y)) {
                        caminho.append('M').append(x).append(' ').append(y).append("h1v1h-1z");
                    }
                }
            }
            return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"256\" height=\"256\" "
                    + "viewBox=\"0 0 " + tamanho + " " + tamanho + "\" shape-rendering=\"crispEdges\">"
                    + "<rect width=\"100%\" height=\"100%\" fill=\"white\"/>"
                    + "<path d=\"" + caminho + "\" fill=\"black\"/></svg>";
        } catch (WriterException | IllegalArgumentException exception) {
            throw new IllegalStateException("Não foi possível gerar o QR code de configuração MFA", exception);
        }
    }
}
