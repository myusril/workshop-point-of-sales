import { requireNativeModule, type NativeModule } from "expo";

export interface BondedPrinter {
  name: string;
  address: string;
  /** Android `BluetoothClass.getDeviceClass()` (0 when unknown). */
  deviceClass: number;
}

export declare class EscposBluetoothNativeModule extends NativeModule {
  isAvailable(): boolean;
  listBondedPrinters(): BondedPrinter[];
  print(address: string, bytes: number[]): Promise<void>;
  cancelPrint(): void;
}

export default requireNativeModule<EscposBluetoothNativeModule>("EscposBluetooth");
