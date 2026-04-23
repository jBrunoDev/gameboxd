/**
 * Exemplos de como usar os serviços Firestore no app
 * Importe as funções do lib/firestore.ts e use nos seus componentes
 */

// ========== Exemplo: Criar um Review ==========
// import { createReview, createActivity } from '@/lib/firestore';
// import { useApp } from '@/app/_layout';

// export function ReviewExample() {
//   const { appUser } = useApp();

//   const handleCreateReview = async () => {
//     try {
//       const result = await createReview(appUser?.id || '', {
//         gameId: '12345',
//         rating: 9,
//         text: 'Jogo incrível! Superou minhas expectativas.',
//       });
//       console.log('Review criado:', result.id);
//     } catch (error) {
//       console.error('Erro ao criar review:', error);
//     }
//   };
// }

// ========== Exemplo: Criar Game Log ==========
// import { createGameLog } from '@/lib/firestore';
// import { useApp } from '@/app/_layout';

// export function GameLogExample() {
//   const { appUser } = useApp();

//   const handleAddToLibrary = async (gameId: string) => {
//     try {
//       await createGameLog(appUser?.id || '', {
//         gameId,
//         status: 'playing',
//         rating: 8,
//       });
//       console.log('Jogo adicionado à biblioteca!');
//     } catch (error) {
//       console.error('Erro:', error);
//     }
//   };
// }

// ========== Exemplo: Buscar todos os Reviews ==========
// import { getAllReviews } from '@/lib/firestore';
// import { useEffect, useState } from 'react';

// export function ReviewFeedExample() {
//   const [reviews, setReviews] = useState([]);

//   useEffect(() => {
//     const fetchReviews = async () => {
//       try {
//         const data = await getAllReviews();
//         setReviews(data);
//       } catch (error) {
//         console.error('Erro ao buscar reviews:', error);
//       }
//     };
//     fetchReviews();
//   }, []);

//   return (
//     <FlatList
//       data={reviews}
//       renderItem={({ item }) => (
//         <View>
//           <Text>{item.text}</Text>
//           <Text>Rating: {item.rating}/10</Text>
//         </View>
//       )}
//     />
//   );
// }

// ========== Exemplo: Curtir um Review ==========
// import { likeReview } from '@/lib/firestore';
// import { useApp } from '@/app/_layout';

// export function LikeReviewExample() {
//   const { appUser } = useApp();

//   const handleLike = async (reviewId: string) => {
//     try {
//       await likeReview(reviewId, appUser?.id || '');
//       console.log('Review curtido!');
//     } catch (error) {
//       console.error('Erro ao curtir:', error);
//     }
//   };
// }

// ========== Exemplo: Seguir Usuário ==========
// import { followUser } from '@/lib/firestore';
// import { useApp } from '@/app/_layout';

// export function FollowExample() {
//   const { appUser } = useApp();

//   const handleFollow = async (targetUserId: string) => {
//     try {
//       await followUser(appUser?.id || '', targetUserId);
//       console.log('Usuário seguido!');
//     } catch (error) {
//       console.error('Erro ao seguir:', error);
//     }
//   };
// }

// ========== Exemplo: Atualizar Perfil ==========
// import { updateUser } from '@/lib/firestore';
// import { useApp } from '@/app/_layout';

// export function ProfileUpdateExample() {
//   const { appUser } = useApp();

//   const handleUpdateProfile = async () => {
//     try {
//       await updateUser(appUser?.id || '', {
//         bio: 'Fã de RPGs e jogos indie',
//         avatarUrl: 'https://...',
//       });
//       console.log('Perfil atualizado!');
//     } catch (error) {
//       console.error('Erro ao atualizar:', error);
//     }
//   };
// }

export default {};
