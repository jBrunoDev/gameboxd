import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSignIn, useSignUp, useClerk } from '@clerk/expo';

export default function AuthScreen() {
  const router = useRouter();
  const { signIn, errors: signInErrors, fetchStatus: signInFetchStatus } = useSignIn();
  const { signUp, errors: signUpErrors, fetchStatus: signUpFetchStatus } = useSignUp();
  const { setActive } = useClerk();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [code, setCode] = useState('');

  const handleLogin = async () => {
    if (!signIn) {
      Alert.alert('Erro', 'Recurso de login indisponível. Recarregue o app.');
      return;
    }
    if (!email.trim() || !password) {
      Alert.alert('Campos obrigatórios', 'Preencha email e senha');
      return;
    }

    setLoading(true);
    try {
      const result = await signIn.create({
        identifier: email.trim(),
        password,
      });

      if (result.error) {
        console.error('[LOGIN] Erro Clerk:', result.error);
        Alert.alert('Erro no login', result.error.message || 'Credenciais inválidas');
        return;
      }

      // After successful creation, check the status
      if (signIn.status === 'complete' && signIn.createdSessionId) {
        await setActive({ session: signIn.createdSessionId });
        Alert.alert('Sucesso!', 'Bem-vindo de volta!');
        router.replace('/(tabs)/home');
      } else if (signIn.status === 'needs_first_factor') {
        Alert.alert('Verificação necessária', 'Por favor, complete a verificação.');
      } else {
        console.warn('Status do login:', signIn.status);
        Alert.alert('Login incompleto', 'Verifique suas credenciais ou tente novamente.');
      }
    } catch (error: any) {
      console.error('[LOGIN] Erro Clerk:', error);
      Alert.alert('Erro no login', error.message || 'Credenciais inválidas');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!signUp) {
      Alert.alert('Erro', 'Recurso de cadastro indisponível. Recarregue o app.');
      return;
    }
    if (!email.trim() || !password) {
      Alert.alert('Campos obrigatórios', 'Preencha email e senha');
      return;
    }

    setLoading(true);
    try {
      const result = await signUp.create({
        emailAddress: email.trim(),
        password,
        username: username.trim() || undefined,
      });

      if (result.error) {
        console.error('[REGISTER] Erro Clerk:', result.error);
        Alert.alert('Erro no cadastro', result.error.message || 'Não foi possível criar a conta');
        return;
      }

      // After successful creation, check the status
      if (signUp.status === 'complete' && signUp.createdSessionId) {
        await setActive({ session: signUp.createdSessionId });
        Alert.alert('Sucesso!', 'Conta criada e verificada!');
        router.replace('/(tabs)/home');
        return;
      }

      // If email verification is needed, send the code
      if (signUp.unverifiedFields.includes('email_address')) {
        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) {
          Alert.alert('Erro ao enviar código', sendResult.error.message);
          return;
        }
        setPendingVerification(true);
        Alert.alert('Verificação', 'Enviamos um código para o seu email.');
      }
    } catch (error: any) {
      console.error('[REGISTER] Erro Clerk:', error);
      Alert.alert('Erro no cadastro', error.message || 'Não foi possível criar a conta');
    } finally {
      setLoading(false);
    }
  };

  const onVerifyPress = async () => {
    if (!signUp) {
      Alert.alert('Erro', 'Recurso de verificação indisponível. Recarregue o app.');
      return;
    }
    if (!code.trim()) {
      Alert.alert('Código inválido', 'Insira o código enviado por e-mail.');
      return;
    }

    setLoading(true);
    try {
      const completeResult = await signUp.verifications.verifyEmailCode({
        code,
      });

      if (completeResult.error) {
        Alert.alert('Erro de verificação', completeResult.error.message || 'Código inválido');
        return;
      }

      // After verification succeeds, finalize the sign-up
      if (signUp.status === 'complete' && signUp.createdSessionId) {
        await setActive({ session: signUp.createdSessionId });
        Alert.alert('Sucesso!', 'Conta criada e verificada!');
        router.replace('/(tabs)/home');
      } else {
        Alert.alert('Verificação pendente', 'O código foi enviado, mas a verificação não foi concluída.');
      }
    } catch (error: any) {
      Alert.alert('Erro de verificação', error.message || 'Código inválido');
    } finally {
      setLoading(false);
    }
  };

  if (pendingVerification) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.content}>
          <Text style={styles.logo}>Verifique seu Email</Text>
          <Text style={styles.subtitle}>Digite o código que enviamos para {email}</Text>
          <TextInput
            style={styles.input}
            placeholder="Código de 6 dígitos"
            placeholderTextColor="#8A8A9D"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoFocus
          />
          <TouchableOpacity style={styles.submitBtn} onPress={onVerifyPress} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Verificar</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={styles.closeBtn}>
            <Ionicons name="close" size={28} color="#F0F0F8" />
          </TouchableOpacity>
        </View>
        <View style={styles.content}>
          <Text style={styles.logo}>Gameboxd</Text>
          <Text style={styles.subtitle}>
            {mode === 'login' ? 'Bem-vindo de volta, gamer' : 'Junte-se à comunidade'}
          </Text>

          {mode === 'register' && (
            <TextInput
              style={styles.input}
              placeholder="Nome de usuário (opcional)"
              placeholderTextColor="#8A8A9D"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#8A8A9D"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Senha"
              placeholderTextColor="#8A8A9D"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color="#8A8A9D" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.disabled]}
            onPress={mode === 'login' ? handleLogin : handleRegister}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>{mode === 'login' ? 'Entrar' : 'Criar Conta'}</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setPassword(''); }}
            style={styles.toggleBtn}
          >
            <Text style={styles.toggleText}>
              {mode === 'login' ? 'Não tem conta? ' : 'Já tem conta? '}
              <Text style={styles.toggleHighlight}>{mode === 'login' ? 'Cadastre-se' : 'Entrar'}</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  headerRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  closeBtn: { padding: 8 },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 80 },
  logo: { fontSize: 40, fontWeight: '900', color: '#6B4BDB', textAlign: 'center', marginBottom: 8, letterSpacing: -2 },
  subtitle: { fontSize: 16, color: '#8A8A9D', textAlign: 'center', marginBottom: 40, lineHeight: 22 },
  input: {
    backgroundColor: '#0D0D16', borderRadius: 14, padding: 16,
    color: '#F0F0F8', fontSize: 16, borderWidth: 1, borderColor: '#1C1C28', marginBottom: 14,
  },
  passwordContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0D0D16', borderRadius: 14,
    borderWidth: 1, borderColor: '#1C1C28', marginBottom: 14,
  },
  passwordInput: { flex: 1, padding: 16, color: '#F0F0F8', fontSize: 16 },
  eyeBtn: { paddingHorizontal: 14 },
  submitBtn: { backgroundColor: '#4829B2', borderRadius: 28, height: 56, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  disabled: { opacity: 0.5 },
  submitBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  toggleBtn: { marginTop: 24, alignItems: 'center' },
  toggleText: { color: '#8A8A9D', fontSize: 14 },
  toggleHighlight: { color: '#6B4BDB', fontWeight: '700' },
});
