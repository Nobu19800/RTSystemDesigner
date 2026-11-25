export const categories = 'Actuator|Animation|Autonomous Decentralized System|Chatbot|Computer Algebra System|Controller|Converter|Database|Educational Tool|Game|ImageProcessiong|Machine Learning|Manipulator|Manufacturing System|Master-Slave|Mobile Robot|Motion Capture|Navigation|Nonholonomic System|Office Suite|Robot|Sample|Script Engine|Sensor|Simulator|Speech Processing|Streaming|Test|Transport System|User Interface|Vehicle|Web Application Server'.split('|');
export const callbacks = 'onInitialize onFinalize onStartup onShutdown onActivated onDeactivated onAborting onError onReset onExecute onStateUpdate onRateChanged'.split(' ');
export function callbackGeneration(name: string, setting?: string): 'ON' | 'OFF' {
  if (setting === 'ON' || setting === 'OFF') return setting;
  return name === 'onInitialize' ? 'ON' : 'OFF';
}
export const positions = ['LEFT', 'RIGHT', 'TOP', 'BOTTOM'];
