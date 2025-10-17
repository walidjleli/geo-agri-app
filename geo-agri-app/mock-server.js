const http = require('http');
const url = require('url');
const { StringDecoder } = require('string_decoder');

const PORT = process.env.PORT || 5000;

let points = [
  {
    _id: 'demo_1',
    owner: 'Ferme El Wadi',
    latitude: '34.052235',
    longitude: '-6.26749',
    surfaceArea: '2.5',
    flowRate: '12.3',
    waterSalinity: '0.5',
    activeLimestone: '1.2',
    organicMatter: '3.4',
    soilSalinity: '0.2',
    soilPh: '7.1'
  },
  {
    _id: 'demo_2',
    ownerName: 'Domaine du Nord',
    latitude: '35.6895',
    longitude: '10.0963',
    surfaceArea: '1.1'
  }
];

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method = req.method.toUpperCase();

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (pathname === '/api/points' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(points));
  }

  if (pathname === '/api/points' && method === 'POST') {
    const decoder = new StringDecoder('utf8');
    let buffer = '';
    req.on('data', (chunk) => { buffer += decoder.write(chunk); });
    req.on('end', () => {
      buffer += decoder.end();
      try {
        const data = JSON.parse(buffer || '{}');
        const newPoint = { ...data, _id: 'local_' + Date.now() };
        points.push(newPoint);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(newPoint));
      } catch (e) {
        res.writeHead(400); return res.end('Invalid JSON');
      }
    });
    return;
  }

  if (pathname.startsWith('/api/points/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    points = points.filter(p => p._id !== id);
    res.writeHead(200); return res.end(JSON.stringify({ ok: true }));
  }

  if (pathname === '/api/chat' && method === 'POST') {
    const decoder = new StringDecoder('utf8');
    let buffer = '';
    req.on('data', (chunk) => { buffer += decoder.write(chunk); });
    req.on('end', () => {
      buffer += decoder.end();
      try {
        const body = JSON.parse(buffer || '{}');
        
        // Trouver le point pertinent
        let relevantPoint = null;
        if (body.pointId) {
          relevantPoint = points.find(p => p._id === body.pointId);
        } else if (body.latitude && body.longitude) {
          // Trouver le point le plus proche
          const lat = parseFloat(body.latitude);
          const lng = parseFloat(body.longitude);
          relevantPoint = points.reduce((closest, p) => {
            const dist = Math.hypot(
              parseFloat(p.latitude || 0) - lat,
              parseFloat(p.longitude || 0) - lng
            );
            return !closest || dist < closest.dist ? { ...p, dist } : closest;
          }, null);
        }
        
        // Générer une réponse intelligente basée sur le point et la question
        let answer = 'Je n\'ai pas compris votre question.';
        const q = body.question?.toLowerCase() || '';
        
        if (relevantPoint) {
          const owner = relevantPoint.owner || relevantPoint.ownerName || relevantPoint.farmName || 'le propriétaire';
          const pointName = `Point de ${owner}`;
          
          if (/pH|acidité/.test(q)) {
            answer = `${pointName}: pH du sol = ${relevantPoint.soilPh || 'N/A'}`;
          } else if (/débit|débit d'eau|débit de l'eau/.test(q)) {
            answer = `${pointName}: Débit estimé = ${relevantPoint.flowRate || 'N/A'} L/min`;
          } else if (/salinité eau|salinité de l'eau|salinité de l'eau/.test(q)) {
            answer = `${pointName}: Salinité de l'eau = ${relevantPoint.waterSalinity || 'N/A'} g/L`;
          } else if (/salinité sol|salinité du sol/.test(q)) {
            answer = `${pointName}: Salinité du sol = ${relevantPoint.soilSalinity || 'N/A'} dS/m`;
          } else if (/calcaire|calcaire actif/.test(q)) {
            answer = `${pointName}: Calcaire actif = ${relevantPoint.activeLimestone || 'N/A'} %`;
          } else if (/matière organique|matière org/.test(q)) {
            answer = `${pointName}: Matière organique = ${relevantPoint.organicMatter || 'N/A'} %`;
          } else if (/surface|hectare|ha/.test(q)) {
            answer = `${pointName}: Surface = ${relevantPoint.surfaceArea || 'N/A'} hectares`;
          } else if (/résumé|résumé|info|informations/.test(q)) {
            answer = `${pointName}:\n- Surface: ${relevantPoint.surfaceArea || 'N/A'} ha\n- Débit: ${relevantPoint.flowRate || 'N/A'} L/min\n- Salinité eau: ${relevantPoint.waterSalinity || 'N/A'} g/L\n- pH sol: ${relevantPoint.soilPh || 'N/A'}`;
          } else {
            answer = `Je n'ai pas trouvé d'info spécifique pour "${body.question}" pour ${pointName}. Vous pouvez demander: pH, débit, salinité, calcaire, matière organique, surface, etc.`;
          }
        } else {
          // Pas de point sélectionné
          if (/pH|acidité/.test(q)) {
            answer = 'Pour une analyse du pH, veuillez sélectionner un point d\'eau sur la carte.';
          } else if (/débit/.test(q)) {
            answer = 'Pour connaître le débit, veuillez sélectionner un point d\'eau sur la carte.';
          } else {
            answer = 'Veuillez d\'abord sélectionner un point d\'eau sur la carte pour que je puisse répondre avec des données pertinentes.';
          }
        }
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ answer }));
      } catch (e) {
        res.writeHead(400); return res.end('Invalid JSON');
      }
    });
    return;
  }

  // default
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`Mock API server listening on http://localhost:${PORT}`);
});
