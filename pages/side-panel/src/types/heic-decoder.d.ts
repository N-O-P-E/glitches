declare module 'heic-decoder' {
  interface HeifImage {
    is_primary(): boolean;
    get_width(): number;
    get_height(): number;
    display(image: ImageData, callback: (image: ImageData | null) => void): void;
    free(): void;
  }
  interface Decoder {
    decoder: unknown;
    decode(buffer: ArrayBuffer): HeifImage[];
  }
  interface Libheif {
    HeifDecoder: new () => Decoder;
    heif_context_free(context: unknown): void;
  }
  const createLibheif: () => Libheif;
  export default createLibheif;
}
