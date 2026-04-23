# ⚡ Fix: Tela de Splash "Travada"

## O Problema
A tela de splash (aquela com o ícone "frontend") estava travada e nunca desaparecia, mesmo que os componentes estivessem carregando por trás.

## A Causa
O arquivo `_layout.tsx` não estava:
1. ✅ Importando `SplashScreen` do `expo-splash-screen`
2. ✅ Importando `useFonts` do `expo-font`
3. ✅ Chamando `SplashScreen.preventAutoHideAsync()` no início
4. ✅ Chamando `SplashScreen.hideAsync()` quando os fonts estavam carregados

## A Solução
Atualizei o `_layout.tsx` para:

```typescript
// 1. Importar no topo
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';

// 2. Prevenir que o SplashScreen saia automaticamente
SplashScreen.preventAutoHideAsync();

// 3. No RootLayout, carregar os fonts
const [fontsLoaded] = useFonts({
  SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
});

// 4. Quando fonts estão carregados, esconder o splash
useEffect(() => {
  if (fontsLoaded) {
    SplashScreen.hideAsync();
  }
}, [fontsLoaded]);

// 5. Não renderizar nada até fonts estarem prontos
if (!fontsLoaded) {
  return null;
}
```

## Flow Agora
1. ⏳ App inicia → SplashScreen aparece
2. 📦 Fonts começam a carregar
3. ✅ Fonts carregam → SplashScreen desaparece
4. 🎮 App renderiza com os componentes

## Para Testar
```bash
# No terminal do app
npm run start
# ou
expo start
```

Agora quando você iniciar o app, a tela de splash vai desaparecer em ~1-2 segundos e você vai ver o app normalmente.

## Se Ainda Estiver Preso
Se ainda ficar preso, pode ser:
1. Erro no Clerk (verifique console)
2. Erro ao carregar dados Firebase (verifique console)
3. Erro ao sincronizar usuário (verifique console)

**Dica:** Abra o console do Expo (pressione `i` para iOS ou `a` para Android) e procure por erros.
