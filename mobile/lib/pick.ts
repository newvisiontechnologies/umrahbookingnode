import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import type { Upload } from './api';

const fromImage = (a: ImagePicker.ImagePickerAsset): Upload => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg' });

/** Camera or gallery (and PDF when allowed): asks the user which, returns the picked file. */
export function pickFile(opts: { pdf?: boolean; title?: string } = {}): Promise<Upload | undefined> {
  return new Promise((resolve) => {
    const camera = async () => {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) return resolve(undefined);
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
      resolve(r.canceled ? undefined : fromImage(r.assets[0]!));
    };
    const gallery = async () => {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      resolve(r.canceled ? undefined : fromImage(r.assets[0]!));
    };
    const pdf = async () => {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      const a = r.canceled ? undefined : r.assets[0];
      resolve(a ? { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/pdf' } : undefined);
    };
    Alert.alert(opts.title ?? 'Add a photo', undefined, [
      { text: 'Take photo', onPress: camera },
      { text: 'Choose from gallery', onPress: gallery },
      ...(opts.pdf ? [{ text: 'Choose PDF', onPress: pdf }] : []),
      { text: 'Cancel', style: 'cancel' as const, onPress: () => resolve(undefined) },
    ]);
  });
}
