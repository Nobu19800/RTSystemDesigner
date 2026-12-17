import type { RTCBuilderProfile } from './RTCProfileSettings';

export type ModuleKind = 'rtc' | 'hakoniwa' | 'ros1' | 'ros2' | 'orin';

export type RTCState =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'ERROR'
  | 'UNKNOWN';


/* =========================================================
 * Data Port
 * ========================================================= */

export type RTCDataPort = {
  id: string;
  name: string;

  portType: 'data';

  direction:
    | 'in'
    | 'out';

  dataType: string;
  profile?: Record<string, string>;
  channelId?: number;
};


/* =========================================================
 * Service Interface
 * ========================================================= */

export type OrinOperation = {
  object: string;
  caoClass: string;
  method: string;
  command: string;
  memberKind?: "method" | "property-get";
  overloads?: OrinOperation["arguments"][];
  returnVariant?: { wrapper: string; arrayLength: number };
  arguments: { name: string; type: string; direction: 'in'; optional?: boolean; repeatable?: boolean }[];
  dataType: string;
  source?: { url: string; section?: string };
};

export type RTCServiceInterface = {
  orinOperation?: OrinOperation;
  orinExecute?: OrinOperation;
  name: string;

  interfaceType: string;
  profile?: Record<string, string>;

  polarity:
    | 'consumer'
    | 'provider';
};


/* =========================================================
 * Service Port
 * ========================================================= */

export type RTCServicePort = {
  rosInterfaceKind?: 'service' | 'action';
  id: string;

  name: string;

  portType:
    'service';

  interfaces:
    RTCServiceInterface[];
  profile?: Record<string, string>;
};


/* =========================================================
 * Port
 * ========================================================= */

export type RTCPort =
  | RTCDataPort
  | RTCServicePort;


/* =========================================================
 * Deployment
 * ========================================================= */

export type RTCDeployment = {
  host: string;

  executable: string;

  workingDirectory: string;

  arguments: string;

  environment: string;
};

export type RTCInstalledLaunch = {
  kind: 'installed';
  deployment?: RTCDeployment;
  platforms?: Partial<Record<'windows' | 'linux', RTCDeployment>>;
};


/* =========================================================
 * rtc.conf
 * ========================================================= */

export type RTCConf = {
  corbaNameServers: string;

  managerShutdownAuto: string;
};


/* =========================================================
 * Configuration
 * ========================================================= */

export type RTCConfiguration = {
  name: string;

  value: string;
  profile?: Record<string, string>;
};


/* =========================================================
 * Implementation specification
 *
 * 生成AI / Codexに渡す実装指示
 * ========================================================= */

export type RTCImplementationSpec = {
  /*
   * RTCが何を実装するかの概要
   */
  summary: string;

  /*
   * 実装しなければならない機能・動作
   */
  requirements: string;

  /*
   * 実装上の制約
   */
  constraints: string;

  /*
   * その他の補足事項
   */
  notes: string;
};


/* =========================================================
 * RTC Node Data
 * ========================================================= */

export type Ros2CatalogParameter = {
  name: string;
  type: string;
  default?: string | number | boolean | (string | number | boolean)[];
};

export type OrinVariable = {
  id: string;
  object: string;
  variableName: string;
  dataType?: string;
  observedLength?: number;
};

export type OrinProvider = {
  provider: string;
  variables: OrinVariable[];
};

export type RTCNodeData = {
  orin?: OrinProvider;
  language?: string;
  sourceLinks?: CatalogSourceLink[];
  launch?: RTCInstalledLaunch;
  moduleKind?: ModuleKind;
  rtcBuilder?: RTCBuilderProfile;
  catalogId?: string;
  ros2?: {
    package: string;
    executable: string;
    namespace: string;
    parametersFile?: string;
    catalogLaunchAvailable?: boolean;
    catalogParameters?: Ros2CatalogParameter[];
  };
  name: string;

  instanceName: string;

  state: RTCState;

  ports: RTCPort[];

  deployment: RTCDeployment;

  rtcConf: RTCConf;

  configuration: RTCConfiguration[];

  /*
   * 生成AI向け実装情報
   */
  implementation: RTCImplementationSpec;
};

export type CatalogSourceLink = {
  label: string;
  url: string;
};
