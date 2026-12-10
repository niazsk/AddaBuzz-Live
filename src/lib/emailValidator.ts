export function isEmailDomainValid(email: string): { valid: boolean; suggestion?: string } {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return { valid: false };
  
  const typos: Record<string, string> = {
    'gmaail.com': 'gmail.com',
    'gmial.com': 'gmail.com',
    'gmal.com': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmail.con': 'gmail.com',
    'yaho.com': 'yahoo.com',
    'hotmal.com': 'hotmail.com',
  };
  
  const suggestion = typos[domain];
  if (suggestion) {
    return { valid: false, suggestion };
  }
  return { valid: true };
}