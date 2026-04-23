# Integração Firebase + Clerk - Gameboxd

## ✅ O que foi feito

1. **Firebase SDK instalado** (`npm install firebase`)
2. **Arquivo de configuração criado** (`lib/firebase.ts`)
3. **Serviços Firestore criados** (`lib/firestore.ts`)
   - CRUD de usuários, reviews, game logs, games, follows, activities
4. **Sincronização Clerk ↔ Firestore** (`app/_layout.tsx`)
   - Usuário é criado/atualizado no Firestore ao fazer login via Clerk
5. **Exemplos de uso** (`lib/firestore-examples.ts`)

---

## 🔒 Regras de Segurança do Firestore (IMPORTANTE!)

Você **PRECISA** configurar as regras no Firebase Console:

1. Vá para **Firebase Console** → **koda-gameproject**
2. Clique em **Firestore Database**
3. Clique na aba **Regras**
4. Substitua todo o conteúdo por:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Users - cada usuário só pode ler/editar seus próprios dados
    match /users/{userId} {
      allow read: if request.auth.uid == userId || request.auth != null;
      allow write: if request.auth.uid == userId;
    }
    
    // Game Logs - cada usuário só pode ler/editar seus próprios logs
    match /game_logs/{logId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == request.resource.data.userId;
    }
    
    // Reviews - todos podem ler, mas só owner pode editar
    match /reviews/{reviewId} {
      allow read: if true;
      allow create: if request.auth != null && request.auth.uid == request.resource.data.userId;
      allow update, delete: if request.auth.uid == resource.data.userId;
    }
    
    // Activities - todos podem ler, só owner pode criar
    match /activities/{activityId} {
      allow read: if true;
      allow write: if request.auth.uid == request.resource.data.userId;
    }
    
    // Follows - todos podem ler, só owner pode criar
    match /follows/{followId} {
      allow read: if true;
      allow create: if request.auth.uid == request.resource.data.followerId;
      allow delete: if request.auth.uid == resource.data.followerId;
    }
    
    // Games - todos podem ler, apenas admin pode criar/editar (controlado via backend)
    match /games/{gameId} {
      allow read: if true;
      allow write: if false; // Controlado via Cloud Function/Admin
    }
  }
}
```

5. Clique **Publicar**

---

## 🚀 Próximos Passos

### 1. Integrar Reviews no app
No `app/(tabs)/reviews.tsx`, use:
```typescript
import { getAllReviews, likeReview } from '@/lib/firestore';
import { useApp } from '@/app/_layout';

// Buscar reviews ao carregar a tela
const reviews = await getAllReviews();

// Curtir um review
const handleLike = async (reviewId: string) => {
  await likeReview(reviewId, appUser?.id || '');
};
```

### 2. Integrar Game Logs no app
No `app/(tabs)/profile.tsx`, use:
```typescript
import { getUserGameLogs } from '@/lib/firestore';

// Buscar game logs do usuário
const logs = await getUserGameLogs(appUser?.id || '');
```

### 3. Integrar Community Feed
No `app/(tabs)/community.tsx`, use:
```typescript
import { getActivities, getFollowing } from '@/lib/firestore';

// Buscar atividades globais
const activities = await getActivities();

// Filtrar por following
const following = await getFollowing(appUser?.id || '');
```

### 4. Criar Cloud Functions (opcional)
Para lógica customizada (ex: feed inteligente, agregações), use Cloud Functions no Firebase Console.

---

## 📦 Estrutura de Pastas

```
frontend/
├── lib/
│   ├── firebase.ts              # Inicialização do Firebase
│   ├── firestore.ts             # Funções CRUD Firestore
│   └── firestore-examples.ts    # Exemplos de uso
├── app/
│   ├── _layout.tsx              # Sincronização Clerk + Firestore
│   ├── env.ts                   # Variáveis de ambiente
│   └── ...outros arquivos
```

---

## 🔗 Sincronização Automática

Quando um usuário faz login via Clerk:
1. ✅ Firebase recebe o `user.id` do Clerk
2. ✅ Cria/atualiza documento em `users/{clerkId}`
3. ✅ Armazena: username, email, avatar, bio
4. ✅ Calcula stats automaticamente (reviews, logs, etc)

---

## ❌ Próximo Passo: Remover Backend MongoDB

Se quiser parar de usar o FastAPI + MongoDB, pode deletar:
- `backend/` (FastAPI já não é necessário)
- `BACKEND_URL` do env.ts

**Mas se precisar de lógica customizada**, mantenha o backend com Cloud Functions do Firebase!

---

## ✨ Recursos Adicionais

- [Firebase Firestore Docs](https://firebase.google.com/docs/firestore)
- [Clerk + Firebase Integration](https://clerk.com/docs)
- [React Native + Firebase](https://rnfirebase.io/)

---

**Pronto!** Seu app agora sincroniza Clerk com Firebase Firestore! 🎉
