<?php

declare(strict_types=1);

const MAX_BODY_BYTES = 15 * 1024 * 1024;

$dataDirectory = __DIR__ . DIRECTORY_SEPARATOR . 'dados';
$dataFile = $dataDirectory . DIRECTORY_SEPARATOR . 'cronograma.txt';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ensureDataDirectory(string $directory): void
{
    if (is_dir($directory)) {
        return;
    }

    if (!mkdir($directory, 0775, true) && !is_dir($directory)) {
        throw new RuntimeException('Não foi possível criar a pasta de dados.');
    }
}

function readStoredModel(string $file)
{
    if (!is_file($file)) {
        return null;
    }

    $handle = fopen($file, 'rb');
    if ($handle === false) {
        throw new RuntimeException('Não foi possível abrir o arquivo de dados.');
    }

    try {
        if (!flock($handle, LOCK_SH)) {
            throw new RuntimeException('Não foi possível bloquear o arquivo para leitura.');
        }
        $contents = stream_get_contents($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }

    if ($contents === false || trim($contents) === '' || trim($contents) === 'null') {
        return null;
    }

    $decoded = json_decode($contents, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new RuntimeException('O arquivo de dados contém JSON inválido.');
    }

    return $decoded;
}

function writeStoredModel(string $file, array $model): void
{
    $encoded = json_encode(
        $model,
        JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
    );

    $handle = fopen($file, 'c+b');
    if ($handle === false) {
        throw new RuntimeException('Não foi possível abrir o arquivo de dados para gravação.');
    }

    try {
        if (!flock($handle, LOCK_EX)) {
            throw new RuntimeException('Não foi possível bloquear o arquivo para gravação.');
        }
        if (!ftruncate($handle, 0) || rewind($handle) === false) {
            throw new RuntimeException('Não foi possível preparar o arquivo de dados.');
        }
        $contents = $encoded . PHP_EOL;
        $written = 0;
        $length = strlen($contents);
        while ($written < $length) {
            $result = fwrite($handle, substr($contents, $written));
            if ($result === false || $result === 0) {
                throw new RuntimeException('Não foi possível gravar o arquivo de dados.');
            }
            $written += $result;
        }
        if (!fflush($handle)) {
            throw new RuntimeException('Não foi possível concluir a gravação do arquivo de dados.');
        }
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }
}

try {
    ensureDataDirectory($dataDirectory);

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        respond(200, ['success' => true, 'data' => readStoredModel($dataFile)]);
    }

    if ($method !== 'POST') {
        header('Allow: GET, POST');
        respond(405, ['success' => false, 'error' => 'Método não permitido.']);
    }

    $contentLength = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($contentLength > MAX_BODY_BYTES) {
        respond(413, ['success' => false, 'error' => 'O conteúdo enviado é muito grande.']);
    }

    $body = file_get_contents('php://input');
    if ($body === false || trim($body) === '') {
        respond(400, ['success' => false, 'error' => 'Nenhum dado foi enviado.']);
    }
    if (strlen($body) > MAX_BODY_BYTES) {
        respond(413, ['success' => false, 'error' => 'O conteúdo enviado é muito grande.']);
    }

    $model = json_decode($body, true);
    if (!is_array($model) || !isset($model['version']) || !isset($model['units']) || !is_array($model['units'])) {
        respond(422, ['success' => false, 'error' => 'O cronograma enviado possui formato inválido.']);
    }

    writeStoredModel($dataFile, $model);
    respond(200, ['success' => true, 'savedAt' => date(DATE_ATOM)]);
} catch (JsonException $exception) {
    respond(400, ['success' => false, 'error' => 'JSON inválido: ' . $exception->getMessage()]);
} catch (Throwable $exception) {
    respond(500, ['success' => false, 'error' => $exception->getMessage()]);
}
