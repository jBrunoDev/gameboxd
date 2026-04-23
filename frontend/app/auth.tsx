import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSignIn, useSignUp, useClerk } from '@clerk/expo';

export default function AuthScreen() {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { setActive } = useClerk();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [code, setCode] = useState('');

  // Forgot password states
  const [forgotStep, setForgotStep] = useState<'idle' | 'send' | 'reset'>('idle');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  const handleSendResetCode = async () => {
    if (!signIn) {
      Alert.alert('Erro', 'Recurso indisponivel. Recarregue o app.');
      return;
    }
    if (!forgotEmail.trim()) {
      Alert.alert('Campo obrigatorio', 'Informe seu email.');
      return;
    }
    setLoading(true);
    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: forgotEmail.trim(),
      });
      setForgotStep('reset');
    } catch (error: any) {
      Alert.alert('Erro', error?.errors?.[0]?.message || 'Nao foi possivel enviar o codigo.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!signIn) {
      Alert.alert('Erro', 'Recurso indisponivel. Recarregue o app.');
      return;
    }
    if (!resetCode.trim()) {
      Alert.alert('Campo obrigatorio', 'Insira o codigo recebido por email.');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      Alert.alert('Senha invalida', 'A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      Alert.alert('Senhas diferentes', 'A confirmacao de senha nao confere.');
      return;
    }
    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code: resetCode.trim(),
        password: newPassword,
      });
      if (result.status === 'complete' && result.createdSessionId) {
        await setActive({ session: result.createdSessionId });
        router.replace('/(tabs)/home');
      } else {
        Alert.alert('Erro', 'Nao foi possivel redefinir a senha. Tente novamente.');
      }
    } catch (error: any) {
      Alert.alert('Erro', error?.errors?.[0]?.message || 'Codigo invalido ou expirado.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!signIn) {
      Alert.alert('Erro', 'Recurso de login indisponivel. Recarregue o app.');
      return;
    }
    if (!email.trim() || !password) {
      Alert.alert('Campos obrigatorios', 'Preencha email e senha');
      return;
    }

    setLoading(true);
    try {
      const result = await signIn.create({
        identifier: email.trim(),
        password,
      });

      if (result.error) {
        Alert.alert('Erro no login', result.error.message || 'Credenciais invalidas');
        return;
      }

      if (signIn.status === 'complete' && signIn.createdSessionId) {
        await setActive({ session: signIn.createdSessionId });
        router.replace('/(tabs)/home');
      } else if (signIn.status === 'needs_first_factor') {
        Alert.alert('Verificacao necessaria', 'Por favor, complete a verificacao.');
      } else {
        Alert.alert('Login incompleto', 'Verifique suas credenciais ou tente novamente.');
      }
    } catch (error: any) {
      Alert.alert('Erro no login', error.message || 'Credenciais invalidas');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!signUp) {
      Alert.alert('Erro', 'Recurso de cadastro indisponivel. Recarregue o app.');
      return;
    }

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      Alert.alert('Campos obrigatorios', 'Preencha username, email e senha');
      return;
    }

    if (username.trim().length < 4) {
      Alert.alert('Username invalido', 'Use no minimo 4 caracteres para o username');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Senha diferente', 'A confirmacao de senha nao confere');
      return;
    }

    setLoading(true);
    try {
      const result = await signUp.create({
        username: username.trim(),
        emailAddress: email.trim(),
        password,
      });

      if (result.error) {
        Alert.alert('Erro no cadastro', result.error.message || 'Nao foi possivel criar a conta');
        return;
      }

      if (signUp.status === 'complete' && signUp.createdSessionId) {
        await setActive({ session: signUp.createdSessionId });
        router.replace('/(tabs)/home');
        return;
      }

      if (signUp.unverifiedFields.includes('email_address')) {
        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) {
          Alert.alert('Erro ao enviar codigo', sendResult.error.message);
          return;
        }
        setPendingVerification(true);
        Alert.alert('Verificacao', 'Enviamos um codigo para o seu email.');
      }
    } catch (error: any) {
      Alert.alert('Erro no cadastro', error.message || 'Nao foi possivel criar a conta');
    } finally {
      setLoading(false);
    }
  };

  const onVerifyPress = async () => {
    if (!signUp) {
      Alert.alert('Erro', 'Recurso de verificacao indisponivel. Recarregue o app.');
      return;
    }
    if (!code.trim()) {
      Alert.alert('Codigo invalido', 'Insira o codigo enviado por e-mail.');
      return;
    }

    setLoading(true);
    try {
      const completeResult = await signUp.verifications.verifyEmailCode({ code });

      if (completeResult.error) {
        Alert.alert('Erro de verificacao', completeResult.error.message || 'Codigo invalido');
        return;
      }

      if (signUp.status === 'complete' && signUp.createdSessionId) {
        await setActive({ session: signUp.createdSessionId });
        router.replace('/(tabs)/home');
      } else {
        Alert.alert('Verificacao pendente', 'O codigo foi enviado, mas a verificacao nao foi concluida.');
      }
    } catch (error: any) {
      Alert.alert('Erro de verificacao', error.message || 'Codigo invalido');
    } finally {
      setLoading(false);
    }
  };

  // Tela: digitar email para receber codigo de reset
  if (forgotStep === 'send') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.bgOrbA} />
        <View style={styles.bgOrbB} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
          <View style={styles.verifyWrap}>
            <View style={styles.authCard}>
              <View style={styles.badgeRow}>
                <View style={styles.badge}>
                  <Ionicons name="lock-closed-outline" size={14} color="#F0F0F8" />
                  <Text style={styles.badgeText}>Recuperar senha</Text>
                </View>
              </View>
              <Text style={styles.title}>Esqueceu a senha?</Text>
              <Text style={styles.subtitle}>Informe seu email e enviaremos um codigo para redefinir sua senha.</Text>

              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Email</Text>
                <TextInput
                  style={styles.input}
                  placeholder="voce@email.com"
                  placeholderTextColor="#8A8A9D"
                  value={forgotEmail}
                  onChangeText={setForgotEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                />
              </View>

              <TouchableOpacity style={[styles.submitBtn, loading && styles.disabled]} onPress={handleSendResetCode} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Enviar codigo</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={styles.footerToggle} onPress={() => { setForgotStep('idle'); setForgotEmail(''); }} disabled={loading}>
                <Text style={styles.footerToggleText}>
                  <Text style={styles.footerToggleHighlight}>Voltar para o login</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Tela: inserir codigo + nova senha
  if (forgotStep === 'reset') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.bgOrbA} />
        <View style={styles.bgOrbB} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.authCard}>
              <View style={styles.badgeRow}>
                <View style={styles.badge}>
                  <Ionicons name="key-outline" size={14} color="#F0F0F8" />
                  <Text style={styles.badgeText}>Nova senha</Text>
                </View>
              </View>
              <Text style={styles.title}>Redefinir senha</Text>
              <Text style={styles.subtitle}>Digite o codigo enviado para {forgotEmail} e escolha uma nova senha.</Text>

              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Codigo de verificacao</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Codigo de 6 digitos"
                  placeholderTextColor="#8A8A9D"
                  value={resetCode}
                  onChangeText={setResetCode}
                  keyboardType="number-pad"
                  autoFocus
                />
              </View>

              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Nova senha</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Minimo 8 caracteres"
                    placeholderTextColor="#8A8A9D"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry={!showNewPassword}
                  />
                  <TouchableOpacity onPress={() => setShowNewPassword(!showNewPassword)} style={styles.eyeBtn}>
                    <Ionicons name={showNewPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#8A8A9D" />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Confirmar nova senha</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Repita a nova senha"
                    placeholderTextColor="#8A8A9D"
                    value={confirmNewPassword}
                    onChangeText={setConfirmNewPassword}
                    secureTextEntry={!showConfirmNewPassword}
                  />
                  <TouchableOpacity onPress={() => setShowConfirmNewPassword(!showConfirmNewPassword)} style={styles.eyeBtn}>
                    <Ionicons name={showConfirmNewPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#8A8A9D" />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity style={[styles.submitBtn, loading && styles.disabled]} onPress={handleResetPassword} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Redefinir senha</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={styles.footerToggle} onPress={() => setForgotStep('send')} disabled={loading}>
                <Text style={styles.footerToggleText}>
                  Nao recebeu o codigo?{' '}
                  <Text style={styles.footerToggleHighlight}>Reenviar</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (pendingVerification) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.bgOrbA} />
        <View style={styles.bgOrbB} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
          <View style={styles.verifyWrap}>
            <View style={styles.authCard}>
              <View style={styles.badgeRow}>
                <View style={styles.badge}>
                  <Ionicons name="mail-open-outline" size={14} color="#F0F0F8" />
                  <Text style={styles.badgeText}>Verificacao</Text>
                </View>
              </View>

              <Text style={styles.title}>Confirme seu email</Text>
              <Text style={styles.subtitle}>Digite o codigo enviado para {email}</Text>

              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Codigo</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Codigo de 6 digitos"
                  placeholderTextColor="#8A8A9D"
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  autoFocus
                />
              </View>

              <TouchableOpacity style={[styles.submitBtn, loading && styles.disabled]} onPress={onVerifyPress} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Verificar e continuar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.bgOrbA} />
      <View style={styles.bgOrbB} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={styles.closeBtn}>
            <Ionicons name="chevron-back" size={20} color="#F0F0F8" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.authCard}>
            <View style={styles.badgeRow}>
              <View style={styles.badge}>
                <Ionicons name="sparkles-outline" size={14} color="#F0F0F8" />
                <Text style={styles.badgeText}>GAMEBOXD</Text>
              </View>
            </View>

            <Text style={styles.title}>{mode === 'login' ? 'Entrar' : 'Criar conta'}</Text>
            <Text style={styles.subtitle}>
              {mode === 'login' ? 'Acesse sua biblioteca e suas reviews.' : 'Junte-se a comunidade com um perfil unico.'}
            </Text>

            <View style={styles.modeSwitch}>
              <TouchableOpacity
                style={[styles.modeBtn, mode === 'login' && styles.modeBtnActive]}
                onPress={() => setMode('login')}
                disabled={loading}
              >
                <Text style={[styles.modeBtnText, mode === 'login' && styles.modeBtnTextActive]}>Entrarr</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeBtn, mode === 'register' && styles.modeBtnActive]}
                onPress={() => setMode('register')}
                disabled={loading}
              >
                <Text style={[styles.modeBtnText, mode === 'register' && styles.modeBtnTextActive]}>Criar-contaa</Text>
              </TouchableOpacity>
            </View>

            {mode === 'register' && (
              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Username</Text>
                <TextInput
                  style={styles.input}
                  placeholder="seu_username"
                  placeholderTextColor="#8A8A9D"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}

            <View style={styles.inputBlock}>
              <Text style={styles.inputLabel}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="voce@email.com"
                placeholderTextColor="#8A8A9D"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputBlock}>
              <Text style={styles.inputLabel}>Senha</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Digite sua senha"
                  placeholderTextColor="#8A8A9D"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#8A8A9D" />
                </TouchableOpacity>
              </View>
            </View>

            {mode === 'register' && (
              <View style={styles.inputBlock}>
                <Text style={styles.inputLabel}>Confirmar senha</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Repita sua senha"
                    placeholderTextColor="#8A8A9D"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                  />
                  <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeBtn}>
                    <Ionicons name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#8A8A9D" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, loading && styles.disabled]}
              onPress={mode === 'login' ? handleLogin : handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitBtnText}>{mode === 'login' ? 'Continuar' : 'Criar conta'}</Text>
              )}
            </TouchableOpacity>

            {mode === 'login' && (
              <TouchableOpacity
                style={styles.forgotLink}
                onPress={() => { setForgotEmail(email.trim()); setForgotStep('send'); }}
                disabled={loading}
              >
                <Text style={styles.forgotLinkText}>Esqueceu a senha?</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.footerToggle}
              onPress={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setUsername('');
                setPassword('');
                setConfirmPassword('');
              }}
              disabled={loading}
            >
              <Text style={styles.footerToggleText}>
                {mode === 'login' ? 'Nao tem conta? ' : 'Ja tem conta? '}
                <Text style={styles.footerToggleHighlight}>{mode === 'login' ? 'Criar agora' : 'Fazer login'}</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: '#05050A',
  },
  bgOrbA: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#4829B2',
    top: -110,
    left: -80,
    opacity: 0.16,
  },
  bgOrbB: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#6B4BDB',
    bottom: -90,
    right: -60,
    opacity: 0.14,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  verifyWrap: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  authCard: {
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    alignSelf: 'stretch',
  },
  badgeRow: {
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  badge: {
    height: 28,
    borderRadius: 999,
    paddingHorizontal: 11,
    backgroundColor: '#161622',
    borderWidth: 1,
    borderColor: '#1C1C28',
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeText: {
    marginLeft: 6,
    fontSize: 11,
    fontWeight: '700',
    color: '#F0F0F8',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#F0F0F8',
    letterSpacing: -0.7,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: '#8A8A9D',
  },
  modeSwitch: {
    marginTop: 16,
    marginBottom: 10,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#161622',
    flexDirection: 'row',
  },
  modeBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: '#4829B2',
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8A8A9D',
  },
  modeBtnTextActive: {
    color: '#F0F0F8',
  },
  inputBlock: {
    marginTop: 10,
  },
  inputLabel: {
    marginBottom: 6,
    marginLeft: 2,
    fontSize: 12,
    fontWeight: '600',
    color: '#8A8A9D',
  },
  input: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
    paddingHorizontal: 14,
    color: '#F0F0F8',
    fontSize: 15,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 14,
    color: '#F0F0F8',
    fontSize: 15,
  },
  eyeBtn: {
    width: 46,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: {
    marginTop: 18,
    height: 52,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4829B2',
  },
  disabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  forgotLink: {
    marginTop: 10,
    alignItems: 'center',
  },
  forgotLinkText: {
    color: '#6B4BDB',
    fontSize: 13,
    fontWeight: '600',
  },
  footerToggle: {
    marginTop: 14,
    alignItems: 'center',
  },
  footerToggleText: {
    color: '#8A8A9D',
    fontSize: 13,
  },
  footerToggleHighlight: {
    color: '#6B4BDB',
    fontWeight: '700',
  },
});
