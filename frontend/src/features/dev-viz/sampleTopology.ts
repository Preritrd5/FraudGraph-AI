// DEVELOPMENT-ONLY VISUALIZATION FEASIBILITY FIXTURE
// Extracted from real HI-Small_Trans_sample.csv non-self-loop rows (Phase 2 scratch sample).
// Purely structural transfer topology — contains ZERO fabricated ML scores or alerts.

export interface DevVizNode {
  id: string;
  bank: string;
  account: string;
  degree: number;
  volume: number;
}

export interface DevVizEdge {
  id: string;
  source: string;
  target: string;
  amount: number;
  currency: string;
  format: string;
  timestamp: string;
}

export const DEV_VIZ_FIXTURE = {
  isDevelopmentOnlyFixture: true as const,
  sourceNote: 'First 30 non-self-loop structural rows from HI-Small_Trans_sample.csv',
  nodes: [
  {
    "id": "03208:8000F4580",
    "bank": "03208",
    "account": "8000F4580",
    "degree": 1,
    "volume": 0.01
  },
  {
    "id": "001:8000F5340",
    "bank": "001",
    "account": "8000F5340",
    "degree": 1,
    "volume": 0.01
  },
  {
    "id": "012:8000EC280",
    "bank": "012",
    "account": "8000EC280",
    "degree": 1,
    "volume": 7.66
  },
  {
    "id": "002439:8017BF800",
    "bank": "002439",
    "account": "8017BF800",
    "degree": 1,
    "volume": 7.66
  },
  {
    "id": "001:8000EDEC0",
    "bank": "001",
    "account": "8000EDEC0",
    "degree": 1,
    "volume": 383.71
  },
  {
    "id": "0211050:80AEF5310",
    "bank": "0211050",
    "account": "80AEF5310",
    "degree": 1,
    "volume": 383.71
  },
  {
    "id": "001:8000F4510",
    "bank": "001",
    "account": "8000F4510",
    "degree": 1,
    "volume": 9.82
  },
  {
    "id": "011813:8011305D0",
    "bank": "011813",
    "account": "8011305D0",
    "degree": 1,
    "volume": 9.82
  },
  {
    "id": "001:8000F4FE0",
    "bank": "001",
    "account": "8000F4FE0",
    "degree": 1,
    "volume": 4.01
  },
  {
    "id": "0245335:812ED62E0",
    "bank": "0245335",
    "account": "812ED62E0",
    "degree": 1,
    "volume": 4.01
  },
  {
    "id": "010:80012FD90",
    "bank": "010",
    "account": "80012FD90",
    "degree": 1,
    "volume": 106.7
  },
  {
    "id": "0036056:812ED6380",
    "bank": "0036056",
    "account": "812ED6380",
    "degree": 1,
    "volume": 106.7
  },
  {
    "id": "012:80012FE00",
    "bank": "012",
    "account": "80012FE00",
    "degree": 1,
    "volume": 0.54
  },
  {
    "id": "013037:805B34210",
    "bank": "013037",
    "account": "805B34210",
    "degree": 1,
    "volume": 0.54
  },
  {
    "id": "012:800131B10",
    "bank": "012",
    "account": "800131B10",
    "degree": 1,
    "volume": 46.86
  },
  {
    "id": "0011642:8131A9A80",
    "bank": "0011642",
    "account": "8131A9A80",
    "degree": 1,
    "volume": 46.86
  },
  {
    "id": "010:8005F0B50",
    "bank": "010",
    "account": "8005F0B50",
    "degree": 1,
    "volume": 86.3
  },
  {
    "id": "013327:810B0FB40",
    "bank": "013327",
    "account": "810B0FB40",
    "degree": 1,
    "volume": 86.3
  },
  {
    "id": "00908:8005FB700",
    "bank": "00908",
    "account": "8005FB700",
    "degree": 1,
    "volume": 3.16
  },
  {
    "id": "0143995:813600910",
    "bank": "0143995",
    "account": "813600910",
    "degree": 1,
    "volume": 3.16
  },
  {
    "id": "001:800A5F020",
    "bank": "001",
    "account": "800A5F020",
    "degree": 1,
    "volume": 1210984.0
  },
  {
    "id": "01420:8006A3840",
    "bank": "01420",
    "account": "8006A3840",
    "degree": 2,
    "volume": 1210987.62
  },
  {
    "id": "01420:8005FD390",
    "bank": "01420",
    "account": "8005FD390",
    "degree": 1,
    "volume": 38386097.0
  },
  {
    "id": "01292:8006A3890",
    "bank": "01292",
    "account": "8006A3890",
    "degree": 2,
    "volume": 38386289.83
  },
  {
    "id": "010:800058100",
    "bank": "010",
    "account": "800058100",
    "degree": 1,
    "volume": 159271.0
  },
  {
    "id": "01688:8005FD430",
    "bank": "01688",
    "account": "8005FD430",
    "degree": 1,
    "volume": 159271.0
  },
  {
    "id": "0217680:80C132DC0",
    "bank": "0217680",
    "account": "80C132DC0",
    "degree": 1,
    "volume": 3.62
  },
  {
    "id": "0121303:80A3C7390",
    "bank": "0121303",
    "account": "80A3C7390",
    "degree": 1,
    "volume": 192.83
  },
  {
    "id": "021611:800AC9010",
    "bank": "021611",
    "account": "800AC9010",
    "degree": 1,
    "volume": 152631.0
  },
  {
    "id": "01467:801008340",
    "bank": "01467",
    "account": "801008340",
    "degree": 2,
    "volume": 152647.9
  },
  {
    "id": "01674:800AC8E30",
    "bank": "01674",
    "account": "800AC8E30",
    "degree": 2,
    "volume": 34451.19
  },
  {
    "id": "01420:801008520",
    "bank": "01420",
    "account": "801008520",
    "degree": 2,
    "volume": 5086.759999999999
  },
  {
    "id": "010:80005D5C0",
    "bank": "010",
    "account": "80005D5C0",
    "degree": 1,
    "volume": 29382.0
  },
  {
    "id": "011474:800AC9400",
    "bank": "011474",
    "account": "800AC9400",
    "degree": 1,
    "volume": 16.03
  },
  {
    "id": "001124:814233CC0",
    "bank": "001124",
    "account": "814233CC0",
    "degree": 2,
    "volume": 163.0
  },
  {
    "id": "01601:800AC9DD0",
    "bank": "01601",
    "account": "800AC9DD0",
    "degree": 1,
    "volume": 25.34
  },
  {
    "id": "0215064:8121CF4B0",
    "bank": "0215064",
    "account": "8121CF4B0",
    "degree": 1,
    "volume": 25.34
  },
  {
    "id": "001411:800AC9E20",
    "bank": "001411",
    "account": "800AC9E20",
    "degree": 1,
    "volume": 146.97
  },
  {
    "id": "0111764:8082250C0",
    "bank": "0111764",
    "account": "8082250C0",
    "degree": 1,
    "volume": 16.9
  },
  {
    "id": "001241:801008480",
    "bank": "001241",
    "account": "801008480",
    "degree": 1,
    "volume": 87.71
  },
  {
    "id": "015723:8065002B0",
    "bank": "015723",
    "account": "8065002B0",
    "degree": 1,
    "volume": 87.71
  },
  {
    "id": "012:80974B620",
    "bank": "012",
    "account": "80974B620",
    "degree": 1,
    "volume": 17.57
  },
  {
    "id": "01674:801009860",
    "bank": "01674",
    "account": "801009860",
    "degree": 3,
    "volume": 954430.0
  },
  {
    "id": "001411:80100A2C0",
    "bank": "001411",
    "account": "80100A2C0",
    "degree": 2,
    "volume": 424251.88
  },
  {
    "id": "001457:80100D180",
    "bank": "001457",
    "account": "80100D180",
    "degree": 2,
    "volume": 3401.38
  },
  {
    "id": "001:80100DB80",
    "bank": "001",
    "account": "80100DB80",
    "degree": 1,
    "volume": 527190.0
  },
  {
    "id": "0012893:80805AE20",
    "bank": "0012893",
    "account": "80805AE20",
    "degree": 1,
    "volume": 6.88
  },
  {
    "id": "015916:803177AF0",
    "bank": "015916",
    "account": "803177AF0",
    "degree": 1,
    "volume": 406.38
  },
  {
    "id": "011318:80100DB30",
    "bank": "011318",
    "account": "80100DB30",
    "degree": 1,
    "volume": 9.57
  },
  {
    "id": "016109:80805A830",
    "bank": "016109",
    "account": "80805A830",
    "degree": 1,
    "volume": 9.57
  }
] as DevVizNode[],
  links: [
  {
    "id": "03208:8000F4580->001:8000F5340",
    "source": "03208:8000F4580",
    "target": "001:8000F5340",
    "amount": 0.01,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:20"
  },
  {
    "id": "012:8000EC280->002439:8017BF800",
    "source": "012:8000EC280",
    "target": "002439:8017BF800",
    "amount": 7.66,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:26"
  },
  {
    "id": "001:8000EDEC0->0211050:80AEF5310",
    "source": "001:8000EDEC0",
    "target": "0211050:80AEF5310",
    "amount": 383.71,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:21"
  },
  {
    "id": "001:8000F4510->011813:8011305D0",
    "source": "001:8000F4510",
    "target": "011813:8011305D0",
    "amount": 9.82,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:04"
  },
  {
    "id": "001:8000F4FE0->0245335:812ED62E0",
    "source": "001:8000F4FE0",
    "target": "0245335:812ED62E0",
    "amount": 4.01,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:08"
  },
  {
    "id": "010:80012FD90->0036056:812ED6380",
    "source": "010:80012FD90",
    "target": "0036056:812ED6380",
    "amount": 106.7,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:17"
  },
  {
    "id": "012:80012FE00->013037:805B34210",
    "source": "012:80012FE00",
    "target": "013037:805B34210",
    "amount": 0.54,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:11"
  },
  {
    "id": "012:800131B10->0011642:8131A9A80",
    "source": "012:800131B10",
    "target": "0011642:8131A9A80",
    "amount": 46.86,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:20"
  },
  {
    "id": "010:8005F0B50->013327:810B0FB40",
    "source": "010:8005F0B50",
    "target": "013327:810B0FB40",
    "amount": 86.3,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:21"
  },
  {
    "id": "00908:8005FB700->0143995:813600910",
    "source": "00908:8005FB700",
    "target": "0143995:813600910",
    "amount": 3.16,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:16"
  },
  {
    "id": "001:800A5F020->01420:8006A3840",
    "source": "001:800A5F020",
    "target": "01420:8006A3840",
    "amount": 1210984.0,
    "currency": "US Dollar",
    "format": "ACH",
    "timestamp": "2022/09/01 00:11"
  },
  {
    "id": "01420:8005FD390->01292:8006A3890",
    "source": "01420:8005FD390",
    "target": "01292:8006A3890",
    "amount": 38386097.0,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:29"
  },
  {
    "id": "010:800058100->01688:8005FD430",
    "source": "010:800058100",
    "target": "01688:8005FD430",
    "amount": 159271.0,
    "currency": "US Dollar",
    "format": "ACH",
    "timestamp": "2022/09/01 00:26"
  },
  {
    "id": "01420:8006A3840->0217680:80C132DC0",
    "source": "01420:8006A3840",
    "target": "0217680:80C132DC0",
    "amount": 3.62,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:14"
  },
  {
    "id": "01292:8006A3890->0121303:80A3C7390",
    "source": "01292:8006A3890",
    "target": "0121303:80A3C7390",
    "amount": 192.83,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:09"
  },
  {
    "id": "021611:800AC9010->01467:801008340",
    "source": "021611:800AC9010",
    "target": "01467:801008340",
    "amount": 152631.0,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:04"
  },
  {
    "id": "01674:800AC8E30->01420:801008520",
    "source": "01674:800AC8E30",
    "target": "01420:801008520",
    "amount": 5069.19,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:15"
  },
  {
    "id": "010:80005D5C0->01674:800AC8E30",
    "source": "010:80005D5C0",
    "target": "01674:800AC8E30",
    "amount": 29382.0,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:29"
  },
  {
    "id": "011474:800AC9400->001124:814233CC0",
    "source": "011474:800AC9400",
    "target": "001124:814233CC0",
    "amount": 16.03,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:07"
  },
  {
    "id": "01601:800AC9DD0->0215064:8121CF4B0",
    "source": "01601:800AC9DD0",
    "target": "0215064:8121CF4B0",
    "amount": 25.34,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:02"
  },
  {
    "id": "001411:800AC9E20->001124:814233CC0",
    "source": "001411:800AC9E20",
    "target": "001124:814233CC0",
    "amount": 146.97,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:02"
  },
  {
    "id": "01467:801008340->0111764:8082250C0",
    "source": "01467:801008340",
    "target": "0111764:8082250C0",
    "amount": 16.9,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:08"
  },
  {
    "id": "001241:801008480->015723:8065002B0",
    "source": "001241:801008480",
    "target": "015723:8065002B0",
    "amount": 87.71,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:10"
  },
  {
    "id": "01420:801008520->012:80974B620",
    "source": "01420:801008520",
    "target": "012:80974B620",
    "amount": 17.57,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:16"
  },
  {
    "id": "01674:801009860->001411:80100A2C0",
    "source": "01674:801009860",
    "target": "001411:80100A2C0",
    "amount": 424245.0,
    "currency": "US Dollar",
    "format": "Cheque",
    "timestamp": "2022/09/01 00:14"
  },
  {
    "id": "01674:801009860->001457:80100D180",
    "source": "01674:801009860",
    "target": "001457:80100D180",
    "amount": 2995.0,
    "currency": "US Dollar",
    "format": "ACH",
    "timestamp": "2022/09/01 00:29"
  },
  {
    "id": "01674:801009860->001:80100DB80",
    "source": "01674:801009860",
    "target": "001:80100DB80",
    "amount": 527190.0,
    "currency": "US Dollar",
    "format": "ACH",
    "timestamp": "2022/09/01 00:11"
  },
  {
    "id": "001411:80100A2C0->0012893:80805AE20",
    "source": "001411:80100A2C0",
    "target": "0012893:80805AE20",
    "amount": 6.88,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:22"
  },
  {
    "id": "001457:80100D180->015916:803177AF0",
    "source": "001457:80100D180",
    "target": "015916:803177AF0",
    "amount": 406.38,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:22"
  },
  {
    "id": "011318:80100DB30->016109:80805A830",
    "source": "011318:80100DB30",
    "target": "016109:80805A830",
    "amount": 9.57,
    "currency": "US Dollar",
    "format": "Credit Card",
    "timestamp": "2022/09/01 00:01"
  }
] as DevVizEdge[],
};
