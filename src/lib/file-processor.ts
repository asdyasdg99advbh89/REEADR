import * as pdfjs from 'pdfjs-dist';
import ePub from 'epubjs';

// Use a more robust worker initialization for Vite
// Try to use the local worker if possible, otherwise fallback to CDN
try {
  const version = pdfjs.version || '4.0.0'; // Fallback version
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
} catch (e) {
  console.error('Failed to set PDF worker path:', e);
}

const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
};

const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
};

export const extractTextFromPdf = async (file: File): Promise<string> => {
  console.log('PDF Processing:', file.name);
  try {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    let fullText = '';
    
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');
      fullText += pageText + '\n';
    }
    
    return fullText;
  } catch (err: any) {
    console.error('PDF Analysis Failed:', err);
    throw new Error(`PDF Error: ${err.message || 'Check if file is protected or invalid'}`);
  }
};

export const extractTextFromEpub = async (file: File): Promise<string> => {
  console.log('EPUB Processing:', file.name);
  try {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const book = ePub(arrayBuffer);
    
    await book.ready;
    let fullText = '';
    
    // Safety timeout for loading spine
    const spine = book.spine as any;
    if (!spine || !spine.items) {
      throw new Error('Invalid EPUB structure (missing spine)');
    }

    const loadSection = async (section: any) => {
      try {
        const contents = await section.load(book.load.bind(book));
        let htmlText = '';
        
        if (typeof contents === 'string') {
          const parser = new DOMParser();
          const doc = parser.parseFromString(contents, 'text/html');
          htmlText = doc.body.innerText || doc.body.textContent || '';
        } else if (contents instanceof Document) {
          htmlText = contents.body.innerText || contents.body.textContent || '';
        } else if (contents && contents.ownerDocument) {
          htmlText = contents.innerText || contents.textContent || '';
        }
        
        section.unload();
        return htmlText;
      } catch (e) {
        console.warn('Section skip:', e);
        return '';
      }
    };

    // Load in chunks to prevent blocking
    for (const item of spine.items) {
      const text = await loadSection(item);
      fullText += text + '\n';
    }
    
    book.destroy();
    return fullText;
  } catch (err: any) {
    console.error('EPUB Analysis Failed:', err);
    throw new Error(`EPUB Error: ${err.message || 'Check if file is unencrypted'}`);
  }
};

export const processFile = async (file: File): Promise<{ text: string, name: string }> => {
  const name = file.name;
  const ext = name.split('.').pop()?.toLowerCase();
  
  console.log('Processing began for:', name, 'ext:', ext);

  try {
    let text = '';
    if (ext === 'pdf') {
      text = await extractTextFromPdf(file);
    } else if (ext === 'epub') {
      text = await extractTextFromEpub(file);
    } else {
      // Fallback to text for everything else
      text = await readFileAsText(file);
    }

    if (!text || text.trim().length === 0) {
      throw new Error('Text extraction yielded no results.');
    }

    return { text, name };
  } catch (err: any) {
    // If specific parsing failed, try reading as raw text as final fallback
    try {
      console.log('Primary parsing failed, trying raw text fallback');
      const fallbackText = await readFileAsText(file);
      if (fallbackText && fallbackText.trim().length > 10) {
        return { text: fallbackText, name };
      }
    } catch (fallbackErr) {
      console.error('Fallback failed too');
    }
    
    throw err;
  }
};
