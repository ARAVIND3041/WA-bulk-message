// Utility to convert HTML from the rich text editor into WhatsApp-compatible Markdown

export function htmlToWhatsAppMarkdown(html) {
  if (!html) return '';

  let text = html;

  // 1. Replace block elements with newlines
  text = text.replace(/<(div|p|h[1-6])[^>]*>/gi, '\n');
  text = text.replace(/<\/(div|p|h[1-6])>/gi, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');

  // 2. Handle lists
  // Unordered lists (ul/li) -> • item
  text = text.replace(/<li[^>]*>/gi, '• ');
  text = text.replace(/<\/li>/gi, '\n');
  text = text.replace(/<\/?ul[^>]*>/gi, '');
  text = text.replace(/<\/?ol[^>]*>/gi, '');

  // 3. Handle Formatting
  // Bold (b, strong) -> *text*
  text = text.replace(/<b\b[^>]*>(.*?)<\/b>/gi, '*$1*');
  text = text.replace(/<strong\b[^>]*>(.*?)<\/strong>/gi, '*$1*');

  // Italic (i, em) -> _text_
  text = text.replace(/<i\b[^>]*>(.*?)<\/i>/gi, '_$1_');
  text = text.replace(/<em\b[^>]*>(.*?)<\/em>/gi, '_$1_');

  // Strikethrough (strike, s, del) -> ~text~
  text = text.replace(/<strike\b[^>]*>(.*?)<\/strike>/gi, '~$1~');
  text = text.replace(/<s\b[^>]*>(.*?)<\/s>/gi, '~$1~');
  text = text.replace(/<del\b[^>]*>(.*?)<\/del>/gi, '~$1~');

  // Monospace (code, pre) -> ```text```
  text = text.replace(/<code\b[^>]*>(.*?)<\/code>/gi, '```$1```');
  text = text.replace(/<pre\b[^>]*>(.*?)<\/pre>/gi, '```$1```');

  // 4. Remove all remaining HTML tags
  text = text.replace(/<[^>]+>/g, '');

  // 5. Clean up extra newlines and spaces
  // Decode HTML entities
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // Trim multiple contiguous newlines to max 2
  text = text.replace(/\n{3,}/g, '\n\n');
  
  // Trim start/end whitespace
  text = text.trim();

  return text;
}
