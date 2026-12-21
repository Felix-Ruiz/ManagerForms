import { supabase, isSupabaseConfigured } from './supabase';

export function compressImage(file, maxWidth = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            resolve({ blob, dataUrl, width, height });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadQuestionPhoto(file, formId, itemId) {
  const { blob, dataUrl, width, height } = await compressImage(file);
  const photoId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (isSupabaseConfigured && supabase && blob) {
    try {
      const filePath = `${formId}/${itemId}/${photoId}.jpg`;
      const { error } = await supabase.storage
        .from('form-photos')
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (!error) {
        const { data } = supabase.storage.from('form-photos').getPublicUrl(filePath);
        if (data?.publicUrl) {
          return {
            id: photoId,
            url: data.publicUrl,
            width,
            height,
            createdAt: new Date().toISOString(),
          };
        }
      } else {
        console.warn('No se pudo subir a Supabase Storage, usando respaldo local:', error.message);
      }
    } catch (err) {
      console.warn('Error subiendo foto, usando respaldo local:', err);
    }
  }

  return {
    id: photoId,
    url: dataUrl,
    width,
    height,
    createdAt: new Date().toISOString(),
  };
}
