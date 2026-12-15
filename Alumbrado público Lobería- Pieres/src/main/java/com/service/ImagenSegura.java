package com.service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;

/**
 * Valida una imagen por su contenido (no por el nombre ni el Content-Type) y la vuelve a generar a
 * partir de los píxeles: el resultado no lleva EXIF, GPS ni nada que viniera agregado al archivo.
 *
 * No aplica la orientación EXIF: eso lo hace el frontend al comprimir, antes de subir.
 */
record ImagenSegura(byte[] datos, String tipoMime, String extension) {

    // Se mira el tamaño declarado antes de decodificar: un archivo chico puede ocupar gigas en memoria
    private static final long MAX_PIXELES = 30_000_000;
    private static final float CALIDAD_JPEG = 0.85f;

    static ImagenSegura desde(byte[] original) {
        try (ImageInputStream entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(original))) {
            Iterator<ImageReader> lectores = ImageIO.getImageReaders(entrada);
            if (!lectores.hasNext()) {
                throw formatoNoAdmitido();
            }
            ImageReader lector = lectores.next();
            try {
                String formato = lector.getFormatName().toLowerCase(Locale.ROOT);
                if (!formato.equals("jpeg") && !formato.equals("png")) {
                    throw formatoNoAdmitido();
                }
                lector.setInput(entrada);
                if ((long) lector.getWidth(0) * lector.getHeight(0) > MAX_PIXELES) {
                    throw new IllegalArgumentException("La imagen tiene demasiada resolución");
                }
                return formato.equals("jpeg") ? jpeg(lector.read(0)) : png(lector.read(0));
            } finally {
                lector.dispose();
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("No se pudo leer la imagen: el archivo está dañado");
        }
    }

    private static IllegalArgumentException formatoNoAdmitido() {
        return new IllegalArgumentException("Solo se admiten fotos JPG o PNG");
    }

    private static ImagenSegura jpeg(BufferedImage imagen) throws IOException {
        ImageWriter escritor = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        try (ImageOutputStream destino = ImageIO.createImageOutputStream(salida)) {
            ImageWriteParam parametros = escritor.getDefaultWriteParam();
            parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            parametros.setCompressionQuality(CALIDAD_JPEG);
            escritor.setOutput(destino);
            escritor.write(null, new IIOImage(copiar(imagen, BufferedImage.TYPE_INT_RGB), null, null), parametros);
        } finally {
            escritor.dispose();
        }
        return new ImagenSegura(salida.toByteArray(), "image/jpeg", "jpg");
    }

    private static ImagenSegura png(BufferedImage imagen) throws IOException {
        int tipo = imagen.getColorModel().hasAlpha() ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        ImageIO.write(copiar(imagen, tipo), "png", salida);
        return new ImagenSegura(salida.toByteArray(), "image/png", "png");
    }

    // Copiar a un lienzo nuevo convierte a sRGB y descarta perfiles de color propios del archivo
    private static BufferedImage copiar(BufferedImage origen, int tipo) {
        BufferedImage copia = new BufferedImage(origen.getWidth(), origen.getHeight(), tipo);
        Graphics2D g = copia.createGraphics();
        g.drawImage(origen, 0, 0, null);
        g.dispose();
        return copia;
    }
}
