import { expect, it, vi } from 'vitest';
vi.mock('../web/storage', () => ({ resolveMedia: (u: string) => u }));
vi.mock('react-native', () => ({ Image: 'Image', Modal: 'Modal', StyleSheet: { create: (s: unknown) => s }, Text: 'Text', TouchableOpacity: 'TouchableOpacity', View: 'View' }));
vi.mock('../src/components/common/Icon', () => ({ Icon: 'Icon' }));
import { collectLoanPhotos } from '../src/screens/loaners/LoanConditionPhotos';

it('lists stored and inline photos in slot order', () => {
  expect(collectLoanPhotos({ rear: '/uploads/loan-agreements/lagr_1/out-rear-1a2b3c4d.jpg', front: 'https://example.test/front.jpg', odometerDash: 'data:image/jpeg;base64,abc' }).map(p => p.label))
    .toEqual(['Front', 'Rear', 'Odo / dash']);
});
it('skips missing values and phone-local links that have no image to load', () => {
  expect(collectLoanPhotos({ front: 'blob:http://localhost/abc', rear: 'file:///x.jpg', driverSide: '' })).toEqual([]);
  expect(collectLoanPhotos(undefined)).toEqual([]);
});
