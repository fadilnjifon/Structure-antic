#!/bin/bash

# ==============================================================================
# Script de Déploiement en Production — PKI Souverain (ANTIC)
# ==============================================================================

set -e

echo "🚀 [1/4] Vérification des prérequis..."
if ! command -v docker &> /dev/null; then
    echo "❌ Docker n'est pas installé sur ce serveur."
    exit 1
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose n'est pas disponible."
    exit 1
fi

COMPOST_CMD="docker-compose"
if docker compose version &> /dev/null; then
    COMPOST_CMD="docker compose"
fi

echo "📋 [2/4] Chargement des variables d'environnement (.env.production)..."
if [ -f ".env.production" ]; then
    cp .env.production .env
    echo "✅ Fichier .env configuré avec succès."
else
    echo "⚠️ Aucun fichier .env.production trouvé, utilisation des valeurs par défaut."
fi

echo "🔨 [3/4] Build des images Docker et démarrage des conteneurs..."
$COMPOST_CMD up -d --build --remove-orphans

echo "⏳ [4/4] Attente du démarrage de la pile applicative..."
sleep 15

echo "🔍 Vérification du statut des services :"
$COMPOST_CMD ps

echo ""
echo "🎉 Déploiement terminé avec succès !"
echo "🌐 Frontend Nginx : http://localhost (ou https://pki.antic.cm)"
echo "🔌 API Backend : http://localhost:8080/api/actuator/health"
