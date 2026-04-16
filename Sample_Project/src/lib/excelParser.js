import * as XLSX from 'xlsx';

/**
 * Parse an Excel file buffer and extract contacts
 * @param {Buffer} buffer - The file buffer
 * @returns {Array} - Array of contact objects
 */
export function parseExcelBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData = XLSX.utils.sheet_to_json(worksheet);

  if (jsonData.length === 0) {
    return [];
  }

  return jsonData.map((row, index) => {
    const keys = Object.keys(row);
    const firstName = row['First Name'] || row['first_name'] || row['FirstName'] || row['first name'] || row[keys[0]] || '';
    const lastName = row['Last Name'] || row['last_name'] || row['LastName'] || row['last name'] || row[keys[1]] || '';
    const phone = row['Phone'] || row['Phone Number'] || row['phone_number'] || row['phone'] || row['Mobile'] || row[keys[2]] || '';

    return {
      firstName: String(firstName).trim(),
      lastName: String(lastName).trim(),
      phone: String(phone).replace(/[^0-9+]/g, '').trim(),
    };
  }).filter(c => c.phone.length >= 10);
}

/**
 * Validate phone number format (Indian format)
 */
export function validatePhone(phone) {
  const cleaned = phone.replace(/[^0-9]/g, '');
  // Accept 10 digit Indian or 12 digit with country code
  return cleaned.length === 10 || cleaned.length === 12 || (cleaned.length === 11 && cleaned.startsWith('0'));
}
