/**
 * 🔀 Proxy Server - Lovable Infinite
 * Deploy no Render.com
 * 
 * Como funciona:
 * 1. Extensão envia requisição para este proxy
 * 2. Proxy reencaminha para api.lovable.dev
 * 3. Reencaminha com headers do Chrome (Origin, Referer, etc)
 * 4. Lovable.dev vê como requisição legítima do browser
 * 5. Proxy devolve resposta para extensão
 */

const http = require('http');
const https = require('https');
const url = require('url');

const LOVABLE_API = 'https://api.lovable.dev';
const PORT = process.env.PORT || 3000;

// Headers que serão reencaminhados para Lovable
const REQUIRED_HEADERS = {
    'Origin': 'https://lovable.dev',
    'Referer': 'https://lovable.dev/',
};

// Criar servidor
const server = http.createServer((req, res) => {
    // Habilitar CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cookie');

    // Handle preflight OPTIONS requests
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // Health check endpoint
    if (req.url === '/health' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            status: 'ok',
            timestamp: new Date().toISOString(),
            proxy: 'Lovable Infinite Proxy Server'
        }));
        return;
    }

    // Endpoint para verificar headers
    if (req.url === '/headers' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            receivedHeaders: req.headers
        }));
        return;
    }

    // Rotear para Lovable API
    if (req.url.startsWith('/')) {
        forwardRequest(req, res);
        return;
    }

    // 404 para qualquer outra coisa
    res.writeHead(404);
    res.end('Not Found');
});

/**
 * Reenche uma requisição para Lovable API
 */
function forwardRequest(req, res) {
    // Parse URL original que chegou no proxy
    const targetUrl = new URL(req.url.replace(/^\//, ''), LOVABLE_API).toString();
    
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} → ${targetUrl}`);

    // Preparar headers para Lovable
    const proxyHeaders = {
        ...req.headers,
        ...REQUIRED_HEADERS,
        // Remover headers problemáticos:
        host: new URL(LOVABLE_API).host,  // Atualizar para host do Lovable
    };

    // Delete problematic headers
    delete proxyHeaders['connection'];

    // Criar requisição para Lovable
    const targetReq = https.request(targetUrl, {
        method: req.method,
        headers: proxyHeaders
    }, (targetRes) => {
        // Coletar dados da resposta
        let data = '';
        targetRes.on('data', (chunk) => {
            data += chunk;
        });

        targetRes.on('end', () => {
            // Reencaminhar headers de resposta
            res.writeHead(targetRes.statusCode, targetRes.headers);
            res.end(data);
        });
    });

    // Handle errors
    targetReq.on('error', (err) => {
        console.error(`Erro ao conectar com Lovable: ${err.message}`);
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            error: 'Bad Gateway',
            message: 'Erro ao conectar com Lovable API',
            details: err.message
        }));
    });

    // Reencaminhar corpo da requisição
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk;
            targetReq.write(chunk);
        });

        req.on('end', () => {
            targetReq.end();
        });

        req.on('error', (err) => {
            console.error(`Erro ao receber dados: ${err.message}`);
            targetReq.abort();
        });
    } else {
        targetReq.end();
    }
}

// Iniciar servidor
server.listen(PORT, () => {
    console.log(`🚀 Proxy Lovable Infinite rodando em porta ${PORT}`);
    console.log(`📡 API destino: ${LOVABLE_API}`);
    console.log(`🔗 Health check: http://localhost:${PORT}/health`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('Recebido SIGTERM, encerrando...');
    server.close(() => {
        console.log('Servidor encerrado');
        process.exit(0);
    });
});
