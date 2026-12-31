// Imported only by the stdio test child. Never make a real outbound request.
globalThis.fetch = async (url, init) => {
  if (String(url) === 'https://test-tenant.coconutcalendar.com/auth/token') {
    return Response.json({ access_token: 'test', token_type: 'Bearer', expires_in: 120 });
  }
  if (
    String(url) === 'https://test-tenant.coconutcalendar.com/api/v2/appointments/8' &&
    init?.method === 'GET'
  ) {
    return Response.json({
      data: { type: 'appointments', id: '8', attributes: { service_id: 2 } },
    });
  }
  throw new Error('Unexpected request in stdio test');
};
