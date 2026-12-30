import { useEffect, useId, useState, type DragEvent } from 'react';

interface ImageFieldProps {
  /** Imagem já salva no card (edição). */
  currentUrl: string | null;
  file: File | null;
  removed: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}

function usePreviewUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

export function ImageField({ currentUrl, file, removed, onPick, onRemove }: ImageFieldProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const previewUrl = usePreviewUrl(file);
  const shownUrl = previewUrl ?? (removed ? null : currentUrl);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) {
      onPick(dropped);
    }
  }

  return (
    <div
      className={`image-field${dragging ? ' image-field--dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {shownUrl ? (
        <img className="image-field__preview" src={shownUrl} alt="Pré-visualização da imagem" />
      ) : (
        <p className="image-field__hint">
          <span className="only-pointer">Arraste uma imagem aqui ou cole com Ctrl+V.</span>
          <span className="only-touch">Tire uma foto ou escolha uma imagem da galeria.</span>
        </p>
      )}
      <div className="image-field__actions">
        {/* Antes do label: o CSS mostra o foco do teclado no label (input:focus-visible + label). */}
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          aria-label="Escolher imagem"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) {
              onPick(picked);
            }
            // Permite escolher o mesmo arquivo de novo depois de removê-lo.
            event.target.value = '';
          }}
        />
        <label className="button button--secondary" htmlFor={inputId}>
          {shownUrl ? 'Trocar imagem' : 'Escolher imagem'}
        </label>
        {shownUrl && (
          <button type="button" className="button button--secondary" onClick={onRemove}>
            Remover imagem
          </button>
        )}
      </div>
    </div>
  );
}
