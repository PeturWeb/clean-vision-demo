// Контакти и единственото място за бъдещ сървър на формата.

export const PHONE = '+359888758999';
export const PHONE_TEXT = '0888 758 999';
export const EMAIL = 'office@cleanvision.bg';
export const VIBER = 'viber://chat?number=%2B359888758999';
export const WHATSAPP = 'https://wa.me/359888758999';
export const MAP_EMBED = 'https://www.google.com/maps?q=42.1171255,24.7179015&z=15&output=embed';

/*
  БЪДЕЩ ENDPOINT
  Засега е празно и сайтът не изпраща нищо сам: формата подготвя текст, а човекът го праща
  през WhatsApp, по имейл или във Viber.
  Когато има сървър, сложете адреса му тук, например 'https://cleanvision.bg/api/zapitvane'.
  Формата ще прати POST с JSON: { ime, telefon, usluga, plosht, kvartal, data, saobshtenie, izbor, tekst }.
  „Получихме запитването“ се показва само ако сървърът отговори с код 2xx.
*/
export const FORM_ENDPOINT = '';
